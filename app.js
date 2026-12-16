/* ============================================
   SPENDWISE - app.js (Firebase Connected)
   Uses Firebase Auth + Firestore with local cache
   Works directly on GitHub Pages
   ============================================ */

<script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js"></script>

const firebaseConfig = {
    apiKey: "AIzaSyAgJKXldCL6qOmc1DS4wgZO8lokULUzMeE",
    authDomain: "personal-expense-tracker-6b00d.firebaseapp.com",
    projectId: "personal-expense-tracker-6b00d",
    storageBucket: "personal-expense-tracker-6b00d.firebasestorage.app",
    messagingSenderId: "1027735493885",
    appId: "1:1027735493885:web:0eddbd0172881f36d07294",
    measurementId: "G-Z07RJZDXQY"
};

// Initialize Firebase (Compat SDK)
if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const fbAuth = typeof firebase !== 'undefined' ? firebase.auth() : null;
const fbDb = typeof firebase !== 'undefined' ? firebase.firestore() : null;

const SpendWise = (function () {
    const KEYS = {
        USER: 'spendwise_current_user',
        SESSION: 'spendwise_session',
        TXNS: 'spendwise_transactions',
        BUDGETS: 'spendwise_budgets',
        FLASH: 'spendwise_flash'
    };

    const IDLE_LIMIT_MS = 30 * 60 * 1000; // 30 minutes

    const DEFAULT_CATEGORIES = [
        { id: 1,  name: 'Salary',           type: 'income' },
        { id: 2,  name: 'Freelance',        type: 'income' },
        { id: 3,  name: 'Business',         type: 'income' },
        { id: 4,  name: 'Investments',      type: 'income' },
        { id: 5,  name: 'Gift',             type: 'income' },
        { id: 6,  name: 'Other Income',     type: 'income' },
        { id: 7,  name: 'Food & Dining',    type: 'expense' },
        { id: 8,  name: 'Groceries',        type: 'expense' },
        { id: 9,  name: 'Transport',        type: 'expense' },
        { id: 10, name: 'Rent & Housing',   type: 'expense' },
        { id: 11, name: 'Utilities & Bills',type: 'expense' },
        { id: 12, name: 'Shopping',         type: 'expense' },
        { id: 13, name: 'Entertainment',    type: 'expense' },
        { id: 14, name: 'Health & Medical', type: 'expense' },
        { id: 15, name: 'Education',        type: 'expense' },
        { id: 16, name: 'Travel',           type: 'expense' },
        { id: 17, name: 'Other Expense',    type: 'expense' }
    ];

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatRupees(n) {
        const num = Number(n) || 0;
        return '₹' + num.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatDate(isoDate) {
        if (!isoDate) return '';
        const parts = isoDate.split('-');
        if (parts.length !== 3) return isoDate;
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const day = String(d.getDate()).padStart(2, '0');
        return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
    }

    function formatMonthYear(year, monthIndex0) {
        const months = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
        ];
        return `${months[monthIndex0]} ${year}`;
    }

    function todayISO() {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function currentMonthISO() {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
    }

    // ---- Flash messages ----
    function setFlash(text, type) {
        writeJSON(KEYS.FLASH, { text, type: type || 'success' });
    }

    function popFlash() {
        const msg = readJSON(KEYS.FLASH, null);
        localStorage.removeItem(KEYS.FLASH);
        return msg;
    }

    // ---- Cloud Sync Helper ----
    async function syncFromCloud(userId) {
        if (!fbDb || !userId) return;
        try {
            // 1. Fetch Transactions
            const txnSnap = await fbDb.collection('users').doc(userId).collection('transactions').get();
            const txns = [];
            txnSnap.forEach(doc => txns.push(doc.data()));
            writeJSON(KEYS.TXNS, txns);

            // 2. Fetch Budgets
            const budgetSnap = await fbDb.collection('users').doc(userId).collection('budgets').get();
            const budgets = {};
            budgetSnap.forEach(doc => {
                budgets[doc.id] = doc.data().amount;
            });
            writeJSON(KEYS.BUDGETS, budgets);
        } catch (err) {
            console.error('Firebase sync error:', err);
        }
    }

    // ---- Auth & Session ----
    function getSession() {
        const sess = readJSON(KEYS.SESSION, null);
        if (!sess) return null;
        if (Date.now() - sess.lastActivity > IDLE_LIMIT_MS) {
            localStorage.removeItem(KEYS.SESSION);
            localStorage.removeItem(KEYS.USER);
            return { expired: true };
        }
        sess.lastActivity = Date.now();
        writeJSON(KEYS.SESSION, sess);
        return sess;
    }

    function requireLogin() {
        const sess = getSession();
        if (!sess) {
            window.location.href = 'login.html';
            return null;
        }
        if (sess.expired) {
            window.location.href = 'login.html?status=session_expired';
            return null;
        }
        const user = readJSON(KEYS.USER, null);
        if (!user || user.id !== sess.userId) {
            localStorage.removeItem(KEYS.SESSION);
            window.location.href = 'login.html';
            return null;
        }
        return user;
    }

    async function register(name, email, password, confirmPassword) {
        name = (name || '').trim().slice(0, 100);
        email = (email || '').trim().toLowerCase();

        if (!name || !email || !password || !confirmPassword) {
            return { ok: false, status: 'empty_fields' };
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return { ok: false, status: 'bad_email' };
        }
        if (password.length < 6) {
            return { ok: false, status: 'short_pass' };
        }
        if (password !== confirmPassword) {
            return { ok: false, status: 'mismatch' };
        }

        try {
            const cred = await fbAuth.createUserWithEmailAndPassword(email, password);
            const uid = cred.user.uid;
            const newUser = {
                id: uid,
                name,
                email,
                createdAt: todayISO()
            };
            await fbDb.collection('users').doc(uid).set(newUser);
            return { ok: true, status: 'registered' };
        } catch (err) {
            if (err.code === 'auth/email-already-in-use') {
                return { ok: false, status: 'email_exists' };
            }
            console.error(err);
            return { ok: false, status: 'error', message: err.message };
        }
    }

    async function login(email, password) {
        email = (email || '').trim().toLowerCase();
        if (!email || !password) {
            return { ok: false, status: 'login_empty' };
        }

        try {
            const cred = await fbAuth.signInWithEmailAndPassword(email, password);
            const uid = cred.user.uid;

            // Get user profile from Firestore
            const doc = await fbDb.collection('users').doc(uid).get();
            const user = doc.exists ? doc.data() : { id: uid, name: email.split('@')[0], email, createdAt: todayISO() };

            writeJSON(KEYS.USER, user);
            writeJSON(KEYS.SESSION, {
                userId: uid,
                lastActivity: Date.now()
            });

            // Download user's transactions & budgets from Firestore
            await syncFromCloud(uid);

            return { ok: true, user };
        } catch (err) {
            console.error(err);
            return { ok: false, status: 'invalid_login' };
        }
    }

    function logout() {
        if (fbAuth) fbAuth.signOut();
        localStorage.removeItem(KEYS.SESSION);
        localStorage.removeItem(KEYS.USER);
        localStorage.removeItem(KEYS.TXNS);
        localStorage.removeItem(KEYS.BUDGETS);
        window.location.href = 'login.html?status=logged_out';
    }

    function updateUserName(userId, newName) {
        newName = (newName || '').trim().slice(0, 100);
        if (!newName) return { ok: false, message: 'Name cannot be empty.' };

        const user = readJSON(KEYS.USER, null);
        if (!user || user.id !== userId) return { ok: false, message: 'User not found.' };

        user.name = newName;
        writeJSON(KEYS.USER, user);

        if (fbDb) {
            fbDb.collection('users').doc(userId).update({ name: newName }).catch(console.error);
        }
        return { ok: true, message: 'Your name has been updated.' };
    }

    async function changePassword(userId, currentPassword, newPassword, confirmPassword) {
        if (!currentPassword || !newPassword || !confirmPassword) {
            return { ok: false, message: 'Please fill all the password fields.' };
        }
        if (newPassword.length < 6) {
            return { ok: false, message: 'New password must be at least 6 characters.' };
        }
        if (newPassword !== confirmPassword) {
            return { ok: false, message: 'New passwords do not match.' };
        }
        try {
            const fbUser = fbAuth.currentUser;
            if (!fbUser) return { ok: false, message: 'Please log in again to change password.' };
            const cred = firebase.auth.EmailAuthProvider.credential(fbUser.email, currentPassword);
            await fbUser.reauthenticateWithCredential(cred);
            await fbUser.updatePassword(newPassword);
            return { ok: true, message: 'Your password has been changed.' };
        } catch (err) {
            return { ok: false, message: 'Current password is wrong or session expired.' };
        }
    }

    // ---- Categories ----
    function getCategories() {
        return DEFAULT_CATEGORIES.slice().sort((a, b) => a.name.localeCompare(b.name));
    }

    function getCategoryById(id) {
        return DEFAULT_CATEGORIES.find(c => Number(c.id) === Number(id)) || null;
    }

    // ---- Transactions ----
    function getAllTransactions() {
        return readJSON(KEYS.TXNS, []);
    }

    function getUserTransactions(userId) {
        return getAllTransactions()
            .filter(t => t.userId === userId)
            .sort((a, b) => {
                if (b.date !== a.date) return b.date.localeCompare(a.date);
                return b.id - a.id;
            });
    }

    function getTransactionById(userId, id) {
        return getAllTransactions().find(t => t.userId === userId && Number(t.id) === Number(id)) || null;
    }

    function addTransaction(userId, { type, categoryId, amount, date, description }) {
        const amt = parseFloat(amount);
        const cat = getCategoryById(categoryId);
        if (!['income', 'expense'].includes(type) || !cat || cat.type !== type) {
            return { ok: false, message: 'Please choose a valid type and category.' };
        }
        if (isNaN(amt) || amt <= 0 || amt > 99999999.99) {
            return { ok: false, message: 'Please enter a valid amount.' };
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
            return { ok: false, message: 'Please choose a valid date.' };
        }

        const newTxn = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            userId,
            type,
            categoryId: Number(categoryId),
            amount: Math.round(amt * 100) / 100,
            date,
            description: (description || '').trim().slice(0, 255)
        };

        const all = getAllTransactions();
        all.push(newTxn);
        writeJSON(KEYS.TXNS, all);

        if (fbDb) {
            fbDb.collection('users').doc(userId)
                .collection('transactions').doc(String(newTxn.id))
                .set(newTxn).catch(console.error);
        }

        return { ok: true, message: 'Transaction added.' };
    }

    function updateTransaction(userId, id, { type, categoryId, amount, date, description }) {
        const amt = parseFloat(amount);
        const cat = getCategoryById(categoryId);
        if (!['income', 'expense'].includes(type) || !cat || cat.type !== type) {
            return { ok: false, message: 'Please choose a valid type and category.' };
        }
        if (isNaN(amt) || amt <= 0 || amt > 99999999.99) {
            return { ok: false, message: 'Please enter a valid amount.' };
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
            return { ok: false, message: 'Please choose a valid date.' };
        }

        const all = getAllTransactions();
        const idx = all.findIndex(t => t.userId === userId && Number(t.id) === Number(id));
        if (idx === -1) {
            return { ok: false, message: 'Transaction not found.' };
        }

        const updatedTxn = {
            ...all[idx],
            type,
            categoryId: Number(categoryId),
            amount: Math.round(amt * 100) / 100,
            date,
            description: (description || '').trim().slice(0, 255)
        };

        all[idx] = updatedTxn;
        writeJSON(KEYS.TXNS, all);

        if (fbDb) {
            fbDb.collection('users').doc(userId)
                .collection('transactions').doc(String(id))
                .set(updatedTxn).catch(console.error);
        }

        return { ok: true, message: 'Transaction updated.' };
    }

    function deleteTransaction(userId, id) {
        const all = getAllTransactions();
        const filtered = all.filter(t => !(t.userId === userId && Number(t.id) === Number(id)));
        if (filtered.length === all.length) {
            return { ok: false, message: 'Transaction not found.' };
        }
        writeJSON(KEYS.TXNS, filtered);

        if (fbDb) {
            fbDb.collection('users').doc(userId)
                .collection('transactions').doc(String(id))
                .delete().catch(console.error);
        }

        return { ok: true, message: 'Transaction deleted.' };
    }

    // ---- Budgets ----
    function getBudget(userId, year, month1to12) {
        const budgets = readJSON(KEYS.BUDGETS, {});
        const key = `${userId}_${year}_${month1to12}`;
        return budgets[key] !== undefined ? Number(budgets[key]) : null;
    }

    function setBudget(userId, year, month1to12, amount) {
        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0 || amt > 99999999.99) {
            return { ok: false, message: 'Please enter a valid budget amount.' };
        }
        const budgets = readJSON(KEYS.BUDGETS, {});
        const key = `${userId}_${year}_${month1to12}`;
        const rounded = Math.round(amt * 100) / 100;
        budgets[key] = rounded;
        writeJSON(KEYS.BUDGETS, budgets);

        if (fbDb) {
            fbDb.collection('users').doc(userId)
                .collection('budgets').doc(key)
                .set({ amount: rounded }).catch(console.error);
        }

        return { ok: true, message: 'Monthly budget saved.' };
    }

    function bindLogout() {
        const btn = document.getElementById('logoutBtn');
        if (btn) {
            btn.addEventListener('click', function (e) {
                e.preventDefault();
                logout();
            });
        }
    }

    return {
        escapeHtml,
        formatRupees,
        formatDate,
        formatMonthYear,
        todayISO,
        currentMonthISO,
        setFlash,
        popFlash,
        getSession,
        requireLogin,
        register,
        login,
        logout,
        updateUserName,
        changePassword,
        getCategories,
        getCategoryById,
        getUserTransactions,
        getTransactionById,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        getBudget,
        setBudget,
        bindLogout,
        syncFromCloud
    };
})();
