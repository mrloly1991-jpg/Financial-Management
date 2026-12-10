/**
 * DataService: sumber data utama adalah API PHP + MySQL.
 * Cache di memori hanya dipakai untuk rendering sinkron; tidak menjadi penyimpanan permanen.
 */
const DataService = {
    currentUser: null,
    transactions: [],
    goals: [],
    education: null,

    async request(endpoint, options = {}) {
        let response;
        try {
            response = await fetch(endpoint, {
                credentials: 'same-origin',
                cache: 'no-store',
                ...options,
                headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
            });
        } catch (error) {
            throw new Error('Server tidak dapat dihubungi. Pastikan Apache dan MySQL XAMPP aktif.');
        }
        let data;
        try { data = await response.json(); }
        catch { throw new Error('Respons server tidak valid. Periksa konfigurasi PHP/API.'); }
        if (!response.ok || data.status === 'error') {
            throw new Error(data.message || `Permintaan gagal (${response.status}).`);
        }
        return data;
    },

    async init() {
        this.currentUser = null;
        this.transactions = [];
        this.goals = [];
        try {
            const session = await this.request('api/auth.php', { method: 'GET', headers: {} });
            this.currentUser = session.user || null;
            if (this.currentUser) await this.loadUserData();
        } catch (error) {
            if (!/Sesi berakhir|401/.test(error.message)) console.warn('Inisialisasi sesi:', error.message);
        }
        return this.currentUser;
    },

    async loadUserData() {
        if (!this.currentUser) {
            this.transactions = [];
            this.goals = [];
            return;
        }
        const [txResult, goalResult] = await Promise.all([
            this.request('api/transactions.php', { method: 'GET', headers: {} }),
            this.request('api/goals.php', { method: 'GET', headers: {} })
        ]);
        this.transactions = (txResult.data || []).map(tx => ({
            id: Number(tx.id), transaction_date: tx.transaction_date,
            title: tx.title, type: tx.type, category_rule: tx.category_rule,
            amount: Number(tx.amount), notes: tx.notes || ''
        }));
        this.goals = (goalResult.data || []).map(goal => ({
            ...goal, id: Number(goal.id), target_amount: Number(goal.target_amount),
            current_amount: Number(goal.current_amount), remaining_days: Number(goal.remaining_days),
            total_days: Number(goal.total_days), missed_days: Number(goal.missed_days),
            status: goal.status
        }));
    },

    getTransactions() { return this.transactions; },
    getGoals() { return this.goals; },
    getCurrentUser() { return this.currentUser; },

    async refreshTransactions() {
        const result = await this.request('api/transactions.php', { method: 'GET', headers: {} });
        this.transactions = (result.data || []).map(tx => ({
            id: Number(tx.id), transaction_date: tx.transaction_date, title: tx.title,
            type: tx.type, category_rule: tx.category_rule, amount: Number(tx.amount), notes: tx.notes || ''
        }));
        return this.transactions;
    },
    async saveTransaction(tx) {
        const payload = {
            tanggal: tx.transaction_date,
            judul: tx.title,
            jenis: tx.type === 'income' ? 'pemasukan' : 'pengeluaran',
            kategori_503020: tx.type === 'income' ? null : tx.category_rule,
            nominal: Number(tx.amount), catatan: tx.notes || ''
        };
        if (tx.id) payload.transaction_id = Number(tx.id);
        await this.request('api/transactions.php', { method: 'POST', body: JSON.stringify(payload) });
        await this.refreshTransactions();
        return this.transactions;
    },
    async deleteTransaction(id) {
        await this.request('api/transactions.php', { method: 'POST', body: JSON.stringify({ action: 'delete', transaction_id: Number(id) }) });
        await this.refreshTransactions();
        return this.transactions;
    },

    async saveGoal(goal) {
        const unitMatch = String(goal.unit_label || '').match(/(hari|minggu|bulan)/i);
        const unit = unitMatch ? unitMatch[1].toLowerCase() : 'hari';
        const value = unit === 'minggu' ? Math.max(1, Math.round(goal.total_days / 7))
            : unit === 'bulan' ? Math.max(1, Math.round(goal.total_days / 30)) : Math.max(1, goal.total_days);
        await this.request('api/goals.php', {
            method: 'POST',
            body: JSON.stringify({ action: 'create', nama_barang: goal.item_name, harga_barang: Number(goal.target_amount), uang_awal: Number(goal.current_amount || 0), tenggat_nilai: value, tenggat_satuan: unit })
        });
        await this.refreshGoals();
        return this.goals;
    },
    async refreshGoals() {
        const result = await this.request('api/goals.php', { method: 'GET', headers: {} });
        this.goals = (result.data || []).map(goal => ({
            ...goal, id: Number(goal.id), target_amount: Number(goal.target_amount),
            current_amount: Number(goal.current_amount), remaining_days: Number(goal.remaining_days),
            total_days: Number(goal.total_days), missed_days: Number(goal.missed_days)
        }));
        return this.goals;
    },
    async depositToGoal(id, amount) {
        await this.request('api/goals.php', { method: 'POST', body: JSON.stringify({ action: 'deposit', goal_id: Number(id), nominal: Number(amount) }) });
        await Promise.all([this.refreshGoals(), this.refreshTransactions()]);
    },
    async simulateMissedDay(id) {
        const goal = this.goals.find(item => item.id === Number(id));
        if (!goal || goal.remaining_days <= 0) return;
        const missed = goal.missed_days + 1;
        const remaining = Math.max(0, goal.remaining_days - 1);
        const remainingAmount = Math.max(0, goal.target_amount - goal.current_amount);
        const daily = remaining > 0 ? Math.ceil(remainingAmount / remaining) : remainingAmount;
        const dateString = goal.target_date;
        await this.request('api/goals.php', {
            method: 'POST', body: JSON.stringify({ action: 'recalculate', goal_id: Number(id), hari_terlewat: 1, setoran_harian_baru: daily, tanggal_target_baru: dateString })
        });
        await this.refreshGoals();
    },
    async deleteGoal(id) {
        await this.request('api/goals.php', { method: 'POST', body: JSON.stringify({ action: 'delete', goal_id: Number(id) }) });
        await this.refreshGoals();
        return this.goals;
    },


    async saveBudgetSimulation({ pemasukan, pct_needs, pct_wants, pct_savings }) {
        return this.request('api/education.php', { method: 'POST', body: JSON.stringify({ action: 'save_simulation', pemasukan, pct_needs, pct_wants, pct_savings }) });
    },

    async saveCaseResponse(caseId, optionId) {
        return this.request('api/education.php', { method: 'POST', body: JSON.stringify({ action: 'save_case_response', case_id: Number(caseId), option_id: Number(optionId) }) });
    },

    async saveQuizAttempt({ jumlah_soal, jumlah_benar, skor, answers, module_id = 1 }) {
        return this.request('api/education.php', {
            method: 'POST',
            body: JSON.stringify({ action: 'save_quiz_attempt', module_id, jumlah_soal, jumlah_benar, skor, answers })
        });
    },

    async login(email, password) {
        try {
            const data = await this.request('api/auth.php', { method: 'POST', body: JSON.stringify({ action: 'login', email, password }) });
            this.currentUser = data.user;
            await this.loadUserData();
            return { success: true, user: data.user, source: 'xampp_mysql' };
        } catch (error) { return { success: false, message: error.message }; }
    },
    async register({ nama, email, password }) {
        try {
            const data = await this.request('api/auth.php', { method: 'POST', body: JSON.stringify({ action: 'register', nama, email, password }) });
            this.currentUser = data.user;
            await this.loadUserData();
            return { success: true, user: data.user, source: 'xampp_mysql' };
        } catch (error) { return { success: false, message: error.message }; }
    },
    async logout() {
        try { await this.request('api/auth.php', { method: 'POST', body: JSON.stringify({ action: 'logout' }) }); }
        finally {
            this.currentUser = null;
            this.transactions = [];
            this.goals = [];
        }
    }
};
