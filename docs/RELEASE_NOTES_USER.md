# 🎉 What's New in Meyker! (Version 0.5.0)

Welcome to Meyker v0.5.0! This release introduces seamless Telegram Bot automation, granular `#tag` tracking with smart autocomplete, and an on-demand AI Spending Advisor powered by Google Gemini.

Here is everything new in this release:

### ✈️ Telegram Bot Automation (Instant Chat Logging)
Log your daily expenses and check budgets straight from Telegram—no extra fees or complicated setup!
* **One-Click Pairing:** Connect your Telegram account in seconds from *More → Telegram Bot*.
* **Natural Language + Tags:** Send messages like `45k kopi susu #food #nongkrong` and Meyker automatically categorizes and tags it.
* **Receipt OCR with Interactive Buttons:** Snap a photo of any receipt and confirm, switch type, or cancel using inline buttons.
* **Quick Commands:** Check your balance across periods (`/saldo`, `/saldo 3bulan`, `/saldo tahun`), inspect budgets (`/budget`), view weekly recaps (`/rekap`), or undo the last entry (`/batal`).

### 🏷️ Transaction Tags & Autocomplete (`#tag`)
* **Flexible Tagging:** Add custom `#tags` to any transaction in the web modal with instant autocomplete suggestions from your history.
* **Click-to-Filter:** Click any `#tag` badge in your transaction list or search `#tag` directly to filter related expenses.

### 🤖 On-Demand AI Spending Advisor & Cashflow Forecast
* **Financial Health Score (1–100):** Get an instant AI-powered review of your 30-day spending habits, budget alerts, and anomalies.
* **30-Day Cashflow Forecast:** See your projected net balance based on recent trends and active recurring subscriptions.
* **Available Everywhere:** Trigger it anytime via the **AI Advisor** button on the dashboard or `/advisor` in Telegram.

---

# 🎉 What's New in Meyker! (Version 0.4.0)

Welcome to Meyker v0.4.0! In this update, we’ve completely overhauled the toolbar experience, introduced an interactive Demo Mode showcase, and supercharged the app's responsiveness behind the scenes.

Here is everything new in this release:

### 🎮 Instant Interactive Demo Mode (`/demo`)
Want to explore Meyker or showcase it without logging in?
* **Zero-Setup Preview:** Jump straight into `/demo` from the login screen or direct link.
* **Realistic Sample Data:** Explore pre-populated transactions, budget health bars, savings goals, and visual charts without connecting to Supabase.
* **Full Interactivity:** Test out filters, modals, and navigation with complete peace of mind.

### 🎛️ Clean & Sleek Dashboard Toolbar
Say goodbye to cluttered buttons! We've reorganized all actions into a clean, modern aesthetic:
* **Data & Sync Menu:** One centralized Radix popover for exporting reports (Excel, CSV, PDF), importing bank statements, and syncing with Google Sheets.
* **More Actions Menu:** Convenient access to Category Management, Receipt Scanner, Recurring Rules, Category Budgets, and Savings Goals.
* **Streamlined Mobile View:** Responsive layout designed to look sharp on both desktop and mobile screens.

### ⚡ Blazing Fast Performance & Modular State
* **Smoother Form Inputs:** We re-architected our state management with **Zustand**. Keystrokes inside transaction and category modals are now isolated and no longer cause unnecessary re-renders across the dashboard and charts.
* **Rock-Solid Reliability:** 100% test passing coverage across all modal and state workflows.

---

# 🎉 What's New in Meyker! (Version 0.3.0)

We’ve been hard at work making Meyker the best financial tracker for you! Our latest update (v0.3.0) is packed with features designed to save you time and help you hit your financial goals faster. 

Here is everything new in this release:

### 🔁 Set it and Forget it: Recurring Transactions & Subscriptions!
Tired of manually entering your rent or Netflix subscription every month? We hear you!
* **Automated Entries:** You can now set up recurring income and expenses. Just tell us if it's daily, weekly, monthly, or yearly, and we’ll automatically log it for you when the due date hits!
* **Subscription Management:** Easily view, pause, or edit all your active subscriptions from a single dashboard. 

### 🎯 Stay on Track: Category Spending Budgets
Want to limit how much you spend on coffee or online shopping?
* **Monthly Spending Caps:** You can now set monthly target budgets for any of your expense categories.
* **Visual Health Indicators:** We’ve added dynamic progress bars so you know exactly where you stand. They are color-coded to keep you safe: Green (Looking good!), Yellow (Getting close!), and Red (Whoops, over budget!).

### 💰 Dream Big: Savings Goals Tracker
Whether you're saving for an Emergency Fund or a New Laptop, we are here to help you get there!
* **Personal Goals:** Create custom savings goals with your target amount, a deadline, and even pick a fun color.
* **Quick Deposits:** Easily contribute funds directly toward your goals and watch your progress grow!

### 📄 Share Your Success: Beautiful PDF Statements
Need a formal record for your taxes, accountant, or just for your own filing cabinet?
* **Professional Exports:** You can now generate branded, professional PDF financial statements with just one click.
* **Clear Summaries:** The PDFs include a clean breakdown of your expenses by category, percentage shares, and a color-coded transaction history table.

### 🏦 Time Saver: Bank Statement Imports
Got a lot of transactions in your bank account that you want to move into Meyker?
* **Bulk Uploads:** You can now upload your CSV or Excel (`.xlsx`) bank statements directly into the app!
* **Smart Auto-Detect:** Our engine automatically recognizes formats from major Indonesian banks (BCA, Mandiri, BRI, CIMB Niaga) to make importing a breeze.
* **Intelligent Auto-Matching:** Meyker will try to automatically guess the right category based on the transaction description so you don't have to categorize everything manually!

---

*Thank you for using Meyker! As always, we are continuously fixing tiny bugs behind the scenes to make your experience as smooth as possible.*
