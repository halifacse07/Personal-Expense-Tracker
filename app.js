/* ============================================
   SPENDWISE - app.js
   Client-side storage & auth engine (localStorage)
   Works directly on GitHub Pages without PHP/MySQL
   ============================================ */

const SpendWise = (function () {
    const KEYS = {
        USERS: 'spendwise_users',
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

    // Simple deterministic hash for localStorage password storage (works on file:// and https://)
    function hashPassword(str) {
        let h1 = 0xdeadbeef ^ str.length;
        let h2 = 0x41c6ce57 ^ str.length;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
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

    // ---- Auth & Session ----
    function getUsers() {
        return readJSON(KEYS.USERS, []);
    }

    function saveUsers(users) {
        writeJSON(KEYS.USERS, users);
    }

    function getSession() {
        const sess = readJSON(KEYS.SESSION, null);
        if (!sess) return null;
        if (Date.now() - sess.lastActivity > IDLE_LIMIT_MS) {
            localStorage.removeItem(KEYS.SESSION);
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
        const user = getUsers().find(u => u.id === sess.userId);
        if (!user) {
            localStorage.removeItem(KEYS.SESSION);
            window.location.href = 'login.html';
            return null;
        }
        return user;
    }

    function register(name, email, password, confirmPassword) {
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

        const users = getUsers();
        if (users.some(u => u.email === email)) {
            return { ok: false, status: 'email_exists' };
        }

        const newUser = {
            id: Date.now(),
            name,
            email,
            passwordHash: hashPassword(password),
            createdAt: todayISO()
        };
        users.push(newUser);
        saveUsers(users);
        return { ok: true, status: 'registered' };
    }

    function login(email, password) {
        email = (email || '').trim().toLowerCase();
        if (!email || !password) {
            return { ok: false, status: 'login_empty' };
        }
        const users = getUsers();
        const user = users.find(u => u.email === email && u.passwordHash === hashPassword(password));
        if (!user) {
            return { ok: false, status: 'invalid_login' };
        }
        writeJSON(KEYS.SESSION, {
            userId: user.id,
            lastActivity: Date.now()
        });
        return { ok: true, user };
    }

    function logout() {
        localStorage.removeItem(KEYS.SESSION);
        window.location.href = 'login.html?status=logged_out';
    }

    function updateUserName(userId, newName) {
        newName = (newName || '').trim().slice(0, 100);
        if (!newName) return { ok: false, message: 'Name cannot be empty.' };
        const users = getUsers();
        const idx = users.findIndex(u => u.id === userId);
        if (idx === -1) return { ok: false, message: 'User not found.' };
        users[idx].name = newName;
        saveUsers(users);
        return { ok: true, message: 'Your name has been updated.' };
    }

    function changePassword(userId, currentPassword, newPassword, confirmPassword) {
        if (!currentPassword || !newPassword || !confirmPassword) {
            return { ok: false, message: 'Please fill all the password fields.' };
        }
        const users = getUsers();
        const idx = users.findIndex(u => u.id === userId);
        if (idx === -1) return { ok: false, message: 'User not found.' };
        if (users[idx].passwordHash !== hashPassword(currentPassword)) {
            return { ok: false, message: 'Current password is wrong.' };
        }
        if (newPassword.length < 6) {
            return { ok: false, message: 'New password must be at least 6 characters.' };
        }
        if (newPassword !== confirmPassword) {
            return { ok: false, message: 'New passwords do not match.' };
        }
        users[idx].passwordHash = hashPassword(newPassword);
        saveUsers(users);
        return { ok: true, message: 'Your password has been changed.' };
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
        const all = getAllTransactions();
        all.push({
            id: Date.now() + Math.floor(Math.random() * 1000),
            userId,
            type,
            categoryId: Number(categoryId),
            amount: Math.round(amt * 100) / 100,
            date,
            description: (description || '').trim().slice(0, 255)
        });
        writeJSON(KEYS.TXNS, all);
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
        all[idx] = {
            ...all[idx],
            type,
            categoryId: Number(categoryId),
            amount: Math.round(amt * 100) / 100,
            date,
            description: (description || '').trim().slice(0, 255)
        };
        writeJSON(KEYS.TXNS, all);
        return { ok: true, message: 'Transaction updated.' };
    }

    function deleteTransaction(userId, id) {
        const all = getAllTransactions();
        const filtered = all.filter(t => !(t.userId === userId && Number(t.id) === Number(id)));
        if (filtered.length === all.length) {
            return { ok: false, message: 'Transaction not found.' };
        }
        writeJSON(KEYS.TXNS, filtered);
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
        budgets[key] = Math.round(amt * 100) / 100;
        writeJSON(KEYS.BUDGETS, budgets);
        return { ok: true, message: 'Monthly budget saved.' };
    }

    // Attach logout handler if #logoutBtn exists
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
        bindLogout
    };
})();
