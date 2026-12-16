/* ============================================
   SPENDWISE - script.js (Firebase Async Connected)
   JavaScript for the Login / Register page.
   ============================================ */

if (document.getElementById('loginForm')) {

    const loginTab = document.getElementById('loginTab');
    const registerTab = document.getElementById('registerTab');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const loginMessage = document.getElementById('loginMessage');
    const registerMessage = document.getElementById('registerMessage');

    const messages = {
        registered:      ['Account created! Please login.', 'success', 'login'],
        logged_out:      ['You have been logged out.', 'success', 'login'],
        session_expired: ['Your session expired. Please login again.', 'error', 'login'],
        invalid_login:   ['Wrong email or password.', 'error', 'login'],
        login_empty:     ['Please enter email and password.', 'error', 'login'],
        email_exists:    ['This email is already registered.', 'error', 'register'],
        empty_fields:    ['Please fill all the fields.', 'error', 'register'],
        short_pass:      ['Password must be at least 6 characters.', 'error', 'register'],
        mismatch:        ['Passwords do not match.', 'error', 'register'],
        bad_email:       ['Please enter a valid email.', 'error', 'register'],
        server_error:    ['Something went wrong. Please try again.', 'error', 'register']
    };

    function showLogin() {
        loginTab.classList.add('active');
        registerTab.classList.remove('active');
        loginForm.classList.add('active');
        registerForm.classList.remove('active');
    }

    function showRegister() {
        registerTab.classList.add('active');
        loginTab.classList.remove('active');
        registerForm.classList.add('active');
        loginForm.classList.remove('active');
    }

    function showStatus(code, customMsg) {
        if (customMsg && (!code || !messages[code])) {
            registerMessage.className = 'form-message';
            registerMessage.textContent = customMsg;
            return;
        }
        if (!code || !messages[code]) return;
        const [text, type, tab] = messages[code];
        const box = tab === 'login' ? loginMessage : registerMessage;
        if (tab === 'login') showLogin();
        else showRegister();
        box.className = type === 'success' ? 'form-message success' : 'form-message';
        box.textContent = text;
    }

    loginTab.addEventListener('click', showLogin);
    registerTab.addEventListener('click', showRegister);

    if (window.location.hash === '#register') {
        showRegister();
    }

    window.addEventListener('hashchange', function () {
        if (window.location.hash === '#register') {
            showRegister();
        }
    });

    // Handle Login submit (Async for Firebase)
    loginForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        loginMessage.textContent = '';

        const btn = loginForm.querySelector('.submit-btn');
        const origText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Logging in...';

        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        const result = await SpendWise.login(email, password);

        btn.disabled = false;
        btn.textContent = origText;

        if (result.ok) {
            window.location.href = 'dashboard.html';
        } else {
            showStatus(result.status);
        }
    });

    // Handle Register submit (Async for Firebase)
    registerForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        registerMessage.textContent = '';

        const btn = registerForm.querySelector('.submit-btn');
        const origText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Creating account...';

        const name = document.getElementById('regName').value;
        const email = document.getElementById('regEmail').value;
        const password = document.getElementById('regPassword').value;
        const confirm = document.getElementById('regConfirm').value;

        const result = await SpendWise.register(name, email, password, confirm);

        btn.disabled = false;
        btn.textContent = origText;

        if (result.ok) {
            registerForm.reset();
            showStatus('registered');
        } else {
            showStatus(result.status, result.message);
        }
    });

    // Read ?status=... if redirected from another page
    const params = new URLSearchParams(window.location.search);
    const status = params.get('status');

    if (status && messages[status]) {
        showStatus(status);
        window.history.replaceState({}, '', 'login.html');
    } else {
        // Already logged in? Go straight to the dashboard
        const sess = SpendWise.getSession();
        if (sess && !sess.expired) {
            window.location.href = 'dashboard.html';
        }
    }
}
