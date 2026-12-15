# SpendWise - Personal Expense Tracker

SpendWise is a multi-page personal finance web application designed to run directly on **GitHub Pages** (pure HTML, CSS, and JavaScript with `localStorage` — no backend server or database required).

## Features
- **Public pages:** Home, About, Features, Login / Register (responsive design)
- **Authentication:** Registration, login, logout, and automatic session expiry after 30 minutes of inactivity
- **Dashboard:** Monthly income, expenses, and balance summary cards
- **Transactions:** Add, edit, and delete income and expenses with categories, date, and note
- **Monthly Budget:** Set a monthly budget and track spending with a colour-coded progress bar
- **History:** View all transactions with month, type, and category filters plus pagination
- **Reports:** Spending by category (doughnut chart) and income vs. expenses for the whole year (bar chart) using Chart.js
- **Profile:** View account stats, update name, and change password

## Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Storage:** Browser `localStorage`
- **Charts:** Chart.js (via CDN)

## How to Host on GitHub Pages
1. Upload all files in this folder directly to the root of your GitHub repository.
2. Go to **Settings** → **Pages**.
3. Under **Branch**, select `main` and folder `/ (root)`, then click **Save**.
4. Wait 1–2 minutes and open your live link (`https://<username>.github.io/<repo-name>/`).
