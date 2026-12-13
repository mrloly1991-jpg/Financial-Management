// Main Application Logic (Skills 1, 2, and 3)
let cashflowChartInstance = null;
let ruleChartInstance = null;
let currentPeriod = 'bulanan';

const formatRupiah = (number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(number || 0);
};

// Navigation Switching
function switchTab(tabId) {
    document.querySelectorAll('.tab-section').forEach(sec => sec.classList.add('hidden'));
    document.getElementById('tab-' + tabId).classList.remove('hidden');

    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.querySelector(`[data-tab="${tabId}"]`);
    if (activeBtn) activeBtn.classList.add('active');
}

const BULAN_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_ID_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatRupiahCompact(value) {
    const num = Number(value) || 0;
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 1000000) {
        const jt = (abs / 1000000).toFixed(abs % 1000000 === 0 ? 0 : 1).replace('.', ',');
        return `${sign}Rp ${jt} jt`;
    }
    if (abs >= 1000) {
        const rb = Math.round(abs / 1000);
        return `${sign}Rp ${rb} rb`;
    }
    return `${sign}Rp ${abs}`;
}

// Period Filtering Logic (Skill 2: Harian, Mingguan, Bulanan - Local Calendar Safe)
function getLocalDateString() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function parseLocalDate(dateStr) {
    const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function formatLocalDate(dateObj) {
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
}

function normalizeDateYMD(dateStr) {
    const match = String(dateStr || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
}

function addDaysToYMD(dateStr, deltaDays) {
    const d = parseLocalDate(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return formatLocalDate(d);
}

function formatDateShortID(dateStr) {
    const d = parseLocalDate(dateStr);
    return `${String(d.getDate()).padStart(2, '0')} ${BULAN_ID_SHORT[d.getMonth()]}`;
}

function formatDateLongID(dateStr) {
    const d = parseLocalDate(dateStr);
    return `${d.getDate()} ${BULAN_ID_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

function getPeriodCalendarInfo(period, referenceDateStr) {
    const refStr = normalizeDateYMD(referenceDateStr) || getLocalDateString();
    const refDate = parseLocalDate(refStr);

    if (period === 'harian') {
        return {
            period: 'harian',
            refStr,
            refDate,
            startStr: refStr,
            endStr: refStr,
            dates: [refStr],
            rangeText: `Harian: ${formatDateLongID(refStr)}`
        };
    }

    if (period === 'mingguan') {
        const dates = [];
        for (let offset = -6; offset <= 0; offset++) {
            dates.push(addDaysToYMD(refStr, offset));
        }
        const startStr = dates[0];
        const endStr = dates[dates.length - 1];
        return {
            period: 'mingguan',
            refStr,
            refDate,
            startStr,
            endStr,
            dates,
            rangeText: `Mingguan (7 Hari): ${formatDateShortID(startStr)} – ${formatDateLongID(endStr)}`
        };
    }

    // Bulanan: seluruh tanggal kalender pada bulan & tahun yang dipilih
    const year = refDate.getFullYear();
    const monthIndex = refDate.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const dates = [];
    for (let day = 1; day <= daysInMonth; day++) {
        dates.push(`${monthPrefix}-${String(day).padStart(2, '0')}`);
    }
    return {
        period: 'bulanan',
        refStr,
        refDate,
        monthPrefix,
        startStr: dates[0],
        endStr: dates[dates.length - 1],
        dates,
        monthLabel: `${BULAN_ID_LONG[monthIndex]} ${year}`,
        rangeText: `Bulanan: ${BULAN_ID_LONG[monthIndex]} ${year}`
    };
}

function filterTransactionsByPeriod(transactions, period, referenceDateStr) {
    const info = getPeriodCalendarInfo(period, referenceDateStr);
    return (transactions || []).filter(tx => {
        const txYMD = normalizeDateYMD(tx.transaction_date);
        if (!txYMD) return false;
        if (info.period === 'harian') {
            return txYMD === info.refStr;
        }
        if (info.period === 'mingguan') {
            return txYMD >= info.startStr && txYMD <= info.endStr;
        }
        return txYMD.startsWith(info.monthPrefix);
    });
}

function setPeriodFilter(period) {
    currentPeriod = period;
    document.querySelectorAll('.period-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.period === period);
    });
    renderAll();
}

function extractTransactionTimeLabel(tx) {
    const raw = tx.transaction_time || tx.waktu || tx.time || tx.created_at || '';
    const match = String(raw).match(/\b(\d{2}:\d{2})(?::\d{2})?\b/);
    return match ? match[1] : '';
}

// Pembantu rekap arus kas per tanggal kalender untuk mode mingguan & bulanan
function buildDailyCashflowSeries(filteredTx, dates) {
    const dayMap = new Map();
    dates.forEach(d => dayMap.set(d, { income: 0, expense: 0 }));

    filteredTx.forEach(tx => {
        const ymd = normalizeDateYMD(tx.transaction_date);
        if (!dayMap.has(ymd)) return;
        const entry = dayMap.get(ymd);
        const amt = Number(tx.amount) || 0;
        if (tx.type === 'income') entry.income += amt;
        else entry.expense += amt;
    });

    return {
        incomeData: dates.map(d => dayMap.get(d).income),
        expenseData: dates.map(d => dayMap.get(d).expense)
    };
}

// Render ringkasan kartu, grafik, dan pemicu edukasi kontekstual pada Dashboard
function renderDashboard() {
    const allTx = DataService.getTransactions() || [];
    const refDate = document.getElementById('filter-date')?.value || getLocalDateString();
    const periodInfo = getPeriodCalendarInfo(currentPeriod, refDate);
    const filteredTx = filterTransactionsByPeriod(allTx, currentPeriod, refDate);

    const periodRangeEl = document.getElementById('active-period-range');
    if (periodRangeEl) periodRangeEl.textContent = periodInfo.rangeText;

    let totalIncome = 0;
    let totalExpense = 0;
    let needsTotal = 0;
    let wantsTotal = 0;
    let savingsTotal = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    // Hitung setiap transaksi satu kali agar ringkasan dan pos 50/30/20 konsisten
    filteredTx.forEach(tx => {
        const amt = Number(tx.amount) || 0;
        if (tx.type === 'income') {
            totalIncome += amt;
            incomeCount++;
        } else {
            totalExpense += amt;
            expenseCount++;
            if (tx.category_rule === 'needs') needsTotal += amt;
            if (tx.category_rule === 'wants') wantsTotal += amt;
            if (tx.category_rule === 'savings') savingsTotal += amt;
        }
    });

    const balance = totalIncome - totalExpense;

    // Perbarui kartu ringkasan dengan pengecekan elemen DOM
    const balanceEl = document.getElementById('card-balance');
    if (balanceEl) {
        balanceEl.textContent = formatRupiah(balance);
        balanceEl.classList.toggle('text-red-600', balance < 0);
        balanceEl.classList.toggle('text-slate-900', balance >= 0);
    }

    const incomeEl = document.getElementById('card-income');
    if (incomeEl) incomeEl.textContent = formatRupiah(totalIncome);

    const expenseEl = document.getElementById('card-expense');
    if (expenseEl) expenseEl.textContent = formatRupiah(totalExpense);

    const savingsEl = document.getElementById('card-savings');
    if (savingsEl) savingsEl.textContent = formatRupiah(savingsTotal);

    const balanceNoteEl = document.getElementById('card-balance-note');
    const incomeNoteEl = document.getElementById('card-income-note');
    const expenseNoteEl = document.getElementById('card-expense-note');
    const savingsNoteEl = document.getElementById('card-savings-note');

    if (filteredTx.length === 0) {
        if (balanceNoteEl) balanceNoteEl.textContent = 'Belum ada transaksi pada periode ini';
        if (incomeNoteEl) incomeNoteEl.textContent = '0 transaksi pemasukan';
        if (expenseNoteEl) expenseNoteEl.textContent = '0 transaksi pengeluaran';
        if (savingsNoteEl) savingsNoteEl.textContent = 'Belum ada alokasi tabungan';
    } else {
        if (balanceNoteEl) {
            balanceNoteEl.textContent = balance < 0
                ? 'Defisit pada periode aktif'
                : (balance > 0 ? 'Surplus pada periode aktif' : 'Pemasukan dan pengeluaran seimbang');
        }
        if (incomeNoteEl) incomeNoteEl.textContent = `${incomeCount} transaksi pemasukan`;
        if (expenseNoteEl) expenseNoteEl.textContent = `${expenseCount} transaksi pengeluaran`;
        if (savingsNoteEl) {
            if (savingsTotal <= 0) {
                savingsNoteEl.textContent = 'Belum ada alokasi tabungan';
            } else if (totalIncome > 0) {
                savingsNoteEl.textContent = `${Math.round((savingsTotal / totalIncome) * 100)}% dari pemasukan periode ini`;
            } else {
                savingsNoteEl.textContent = 'Pos tabungan tercatat';
            }
        }
    }

    // Perbarui grafik arus kas & rasio 50/30/20
    updateCharts(filteredTx, periodInfo, totalIncome, totalExpense, needsTotal, wantsTotal, savingsTotal);

    // Perbarui rekomendasi edukasi kontekstual
    renderContextualRecommendations(totalIncome, totalExpense, needsTotal, wantsTotal, savingsTotal, filteredTx.length);
}

function updateCharts(filteredTx, periodInfo, income, expense, needs, wants, savings) {
    updateCashflowChart(filteredTx, periodInfo, income, expense);
    updateRuleChart(income, needs, wants, savings);
}

function updateCashflowChart(filteredTx, periodInfo, totalIncome, totalExpense) {
    const canvas = document.getElementById('cashflowChart');
    const emptyEl = document.getElementById('cashflow-empty-state');
    const subtitleEl = document.getElementById('cashflow-chart-subtitle');
    const modeEl = document.getElementById('cashflow-chart-mode');
    if (!canvas) return;

    if (modeEl) {
        modeEl.textContent = periodInfo.period === 'harian'
            ? 'Harian'
            : (periodInfo.period === 'mingguan' ? 'Mingguan (7 Hari)' : 'Bulanan');
    }

    if (cashflowChartInstance) {
        cashflowChartInstance.destroy();
        cashflowChartInstance = null;
    }

    if (filteredTx.length === 0) {
        canvas.classList.add('hidden');
        if (emptyEl) emptyEl.classList.remove('hidden');
        if (subtitleEl) subtitleEl.textContent = `${periodInfo.rangeText} — belum ada transaksi tercatat.`;
        return;
    }

    canvas.classList.remove('hidden');
    if (emptyEl) emptyEl.classList.add('hidden');

    let chartType = 'bar';
    let labels = [];
    let incomeData = [];
    let expenseData = [];
    let tooltipTitlePrefix = '';

    if (periodInfo.period === 'harian') {
        const timeBuckets = new Map();
        let hasAnyTime = false;

        filteredTx.forEach(tx => {
            const timeLabel = extractTransactionTimeLabel(tx);
            if (timeLabel) hasAnyTime = true;
            const key = timeLabel || 'Ringkasan';
            if (!timeBuckets.has(key)) {
                timeBuckets.set(key, { income: 0, expense: 0 });
            }
            const bucket = timeBuckets.get(key);
            const amt = Number(tx.amount) || 0;
            if (tx.type === 'income') bucket.income += amt;
            else bucket.expense += amt;
        });

        if (hasAnyTime) {
            const sortedKeys = Array.from(timeBuckets.keys()).sort();
            chartType = sortedKeys.length > 1 ? 'line' : 'bar';
            labels = sortedKeys;
            incomeData = sortedKeys.map(k => timeBuckets.get(k).income);
            expenseData = sortedKeys.map(k => timeBuckets.get(k).expense);
            tooltipTitlePrefix = `${formatDateLongID(periodInfo.refStr)} • Pukul `;
            if (subtitleEl) {
                subtitleEl.textContent = `Perkembangan pemasukan & pengeluaran berdasarkan waktu pada ${formatDateLongID(periodInfo.refStr)}`;
            }
        } else {
            chartType = 'bar';
            labels = [formatDateLongID(periodInfo.refStr)];
            incomeData = [totalIncome];
            expenseData = [totalExpense];
            if (subtitleEl) {
                subtitleEl.textContent = `Ringkasan arus kas pada tanggal ${formatDateLongID(periodInfo.refStr)}`;
            }
        }
    } else if (periodInfo.period === 'mingguan') {
        const series = buildDailyCashflowSeries(filteredTx, periodInfo.dates);
        chartType = 'bar';
        labels = periodInfo.dates.map(d => formatDateShortID(d));
        incomeData = series.incomeData;
        expenseData = series.expenseData;
        if (subtitleEl) {
            subtitleEl.textContent = `Perkembangan arus kas selama 7 hari kalender (${formatDateShortID(periodInfo.startStr)} – ${formatDateLongID(periodInfo.endStr)})`;
        }
    } else {
        const series = buildDailyCashflowSeries(filteredTx, periodInfo.dates);
        chartType = 'line';
        labels = periodInfo.dates.map(d => d.slice(8, 10));
        incomeData = series.incomeData;
        expenseData = series.expenseData;
        tooltipTitlePrefix = 'Tanggal ';
        if (subtitleEl) {
            subtitleEl.textContent = `Perkembangan pemasukan & pengeluaran per tanggal pada ${periodInfo.monthLabel}`;
        }
    }

    const datasets = chartType === 'line'
        ? [
            {
                label: 'Pemasukan',
                data: incomeData,
                borderColor: '#10B981',
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                borderWidth: 2.5,
                tension: 0.25,
                fill: true,
                pointRadius: incomeData.map(v => (v > 0 ? 4 : 2)),
                pointHoverRadius: 6,
                pointBackgroundColor: '#10B981'
            },
            {
                label: 'Pengeluaran',
                data: expenseData,
                borderColor: '#EF4444',
                backgroundColor: 'rgba(239, 68, 68, 0.10)',
                borderWidth: 2.5,
                tension: 0.25,
                fill: true,
                pointRadius: expenseData.map(v => (v > 0 ? 4 : 2)),
                pointHoverRadius: 6,
                pointBackgroundColor: '#EF4444'
            }
        ]
        : [
            {
                label: 'Pemasukan',
                data: incomeData,
                backgroundColor: '#10B981',
                borderRadius: 6,
                maxBarThickness: 36
            },
            {
                label: 'Pengeluaran',
                data: expenseData,
                backgroundColor: '#EF4444',
                borderRadius: 6,
                maxBarThickness: 36
            }
        ];

    const ctxCashflow = canvas.getContext('2d');
    cashflowChartInstance = new Chart(ctxCashflow, {
        type: chartType,
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: { usePointStyle: true, boxWidth: 8, padding: 14 }
                },
                tooltip: {
                    callbacks: {
                        title: (items) => {
                            if (!items.length) return '';
                            const idx = items[0].dataIndex;
                            if (periodInfo.period === 'bulanan' && periodInfo.dates[idx]) {
                                return formatDateLongID(periodInfo.dates[idx]);
                            }
                            if (periodInfo.period === 'mingguan' && periodInfo.dates[idx]) {
                                return formatDateLongID(periodInfo.dates[idx]);
                            }
                            return `${tooltipTitlePrefix}${items[0].label}`;
                        },
                        label: (ctx) => `${ctx.dataset.label}: ${formatRupiah(ctx.parsed.y)}`
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: {
                        autoSkip: periodInfo.period === 'bulanan',
                        maxTicksLimit: periodInfo.period === 'bulanan' ? 12 : 10,
                        font: { size: 11 }
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        font: { size: 11 },
                        callback: (value) => formatRupiahCompact(value)
                    }
                }
            }
        }
    });
}

function updateRuleChart(income, needs, wants, savings) {
    const canvas = document.getElementById('ruleChart');
    const emptyEl = document.getElementById('rule-empty-state');
    const badgeNeeds = document.getElementById('badge-needs');
    const badgeWants = document.getElementById('badge-wants');
    const badgeSavings = document.getElementById('badge-savings');
    if (!canvas) return;

    if (ruleChartInstance) {
        ruleChartInstance.destroy();
        ruleChartInstance = null;
    }

    const totalAlloc = needs + wants + savings;

    if (totalAlloc <= 0) {
        canvas.classList.add('hidden');
        if (emptyEl) emptyEl.classList.remove('hidden');

        const textNeeds = income > 0 ? '0% dr pemasukan (Ideal 50%)' : 'Belum ada data (Ideal 50%)';
        const textWants = income > 0 ? '0% dr pemasukan (Ideal 30%)' : 'Belum ada data (Ideal 30%)';
        const textSavings = income > 0 ? '0% dr pemasukan (Ideal 20%)' : 'Belum ada data (Ideal 20%)';

        if (badgeNeeds) badgeNeeds.textContent = textNeeds;
        if (badgeWants) badgeWants.textContent = textWants;
        if (badgeSavings) badgeSavings.textContent = textSavings;
        return;
    }

    canvas.classList.remove('hidden');
    if (emptyEl) emptyEl.classList.add('hidden');

    const ctxRule = canvas.getContext('2d');
    ruleChartInstance = new Chart(ctxRule, {
        type: 'doughnut',
        data: {
            labels: ['Kebutuhan (Ideal 50%)', 'Keinginan (Ideal 30%)', 'Tabungan (Ideal 20%)'],
            datasets: [{
                data: [needs, wants, savings],
                backgroundColor: ['#3B82F6', '#F59E0B', '#10B981'],
                borderColor: '#FFFFFF',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '64%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { usePointStyle: true, boxWidth: 8, padding: 12, font: { size: 11 } }
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const val = Number(ctx.parsed) || 0;
                            if (income > 0) {
                                const pct = Math.round((val / income) * 100);
                                return `${ctx.label}: ${formatRupiah(val)} (${pct}% dari pemasukan)`;
                            }
                            return `${ctx.label}: ${formatRupiah(val)} (belum ada pemasukan periode ini)`;
                        }
                    }
                }
            }
        }
    });

    // Perbarui badge persentase atau nominal kategori terhadap pemasukan periode aktif
    if (income > 0) {
        const pNeeds = Math.round((needs / income) * 100);
        const pWants = Math.round((wants / income) * 100);
        const pSavings = Math.round((savings / income) * 100);

        if (badgeNeeds) badgeNeeds.textContent = `${pNeeds}% dr pemasukan (Ideal 50%)`;
        if (badgeWants) badgeWants.textContent = `${pWants}% dr pemasukan (Ideal 30%)`;
        if (badgeSavings) badgeSavings.textContent = `${pSavings}% dr pemasukan (Ideal 20%)`;
    } else {
        if (badgeNeeds) badgeNeeds.textContent = `${formatRupiah(needs)} (Pemasukan Rp 0)`;
        if (badgeWants) badgeWants.textContent = `${formatRupiah(wants)} (Pemasukan Rp 0)`;
        if (badgeSavings) badgeSavings.textContent = `${formatRupiah(savings)} (Pemasukan Rp 0)`;
    }
}

// Pemicu edukasi kontekstual pada Dashboard
function renderContextualRecommendations(income, expense, needs, wants, savings, txCount = 0) {
    const container = document.getElementById('contextual-edu-alerts');
    if (!container) return;

    const goals = DataService.getGoals() || [];
    const hasDelayedGoal = goals.some(g => g.missed_days > 0);

    if (txCount === 0 && !hasDelayedGoal) {
        container.innerHTML = `
            <div class="border-l-4 border-slate-400 bg-white text-slate-800 p-4 rounded-r-xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                    <span class="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase tracking-wider">BELUM ADA DATA PERIODE INI</span>
                    <h4 class="font-bold text-base mt-1">Catat Transaksi untuk Melihat Analisis Keuangan</h4>
                    <p class="text-sm text-slate-600">Tambahkan pemasukan atau pengeluaran pada periode ini untuk memantau rasio 50/30/20 dan mendapatkan saran edukasi yang sesuai.</p>
                </div>
                <button onclick="switchTab('laporan')" class="shrink-0 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition">
                    + Catat Transaksi
                </button>
            </div>
        `;
        return;
    }

    const alerts = [];
    const base = income > 0 ? income : 1;
    const wantsRatio = income > 0 ? (wants / base) * 100 : 0;
    const savingsRatio = income > 0 ? (savings / base) * 100 : 0;

    if (expense > income && expense > 0) {
        alerts.push({
            color: 'border-red-500 bg-red-50 text-red-900',
            badge: 'PERINGATAN DEFISIT',
            title: 'Strategi Menghentikan Kebocoran Uang & Evaluasi Pengeluaran',
            desc: 'Pengeluaran Anda pada periode ini melebihi pemasukan. Segera audit pos pengeluaran non-esensial dan terapkan aturan tunggu 24 jam sebelum membeli barang.'
        });
    }

    if (wantsRatio > 30) {
        alerts.push({
            color: 'border-amber-500 bg-amber-50 text-amber-900',
            badge: `POS KEINGINAN ${Math.round(wantsRatio)}% (>30%)`,
            title: 'Cara Membedakan Kebutuhan vs Keinginan & Mengatasi Impulsive Buying',
            desc: 'Alokasi keinginan Anda melampaui batas ideal 30%. Gunakan metode skala prioritas agar dana tabungan tidak tergerus.'
        });
    }

    if ((income > 0 && savingsRatio < 20) || hasDelayedGoal) {
        alerts.push({
            color: 'border-emerald-500 bg-emerald-50 text-emerald-900',
            badge: hasDelayedGoal ? 'TARGET BARANG TERLAMBAT' : 'TABUNGAN < 20%',
            title: 'Tips Menabung Konsisten dengan Metode Pay Yourself First',
            desc: 'Sisihkan minimal 20% uang di awal saat menerima pemasukan (bukan menunggu sisa uang di akhir bulan) agar target barang tercapai tepat waktu.'
        });
    }

    if (alerts.length === 0) {
        alerts.push({
            color: 'border-blue-500 bg-blue-50 text-blue-900',
            badge: 'KONDISI SEHAT',
            title: 'Arus Kas & Rasio 50/30/20 Anda Terkendali!',
            desc: 'Pertahankan kedisiplinan mencatat keuangan dan uji pemahaman Anda melalui Kuis Literasi Finansial di menu Edukasi Interaktif.'
        });
    }

    container.innerHTML = alerts.map(a => `
        <div class="border-l-4 ${a.color} p-4 rounded-r-xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
                <span class="text-xs font-bold px-2 py-0.5 rounded bg-white/80 uppercase tracking-wider">${a.badge}</span>
                <h4 class="font-bold text-base mt-1">${a.title}</h4>
                <p class="text-sm opacity-90">${a.desc}</p>
            </div>
            <button onclick="switchTab('edukasi')" class="shrink-0 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition">
                Pelajari Modul &rarr;
            </button>
        </div>
    `).join('');
}

function syncTransactionCategoryState() {
    const typeEl = document.getElementById('tx-type');
    const catEl = document.getElementById('tx-category');
    const hintEl = document.getElementById('tx-category-hint');
    if (!typeEl || !catEl) return;

    const isIncome = typeEl.value === 'income';
    catEl.disabled = isIncome;
    if (hintEl) hintEl.classList.toggle('hidden', !isIncome);
}

// Menormalkan nilai aturan kategori 50/30/20 agar pencocokan konsisten
function normalizeCategoryRule(rule) {
    return String(rule || '').trim().toLowerCase();
}

// Skill 2: Transaction History & Multi-Period Report Table
function renderTransactionsTable() {
    const allTx = DataService.getTransactions() || [];
    const refDate = document.getElementById('filter-date')?.value || getLocalDateString();
    const periodInfo = getPeriodCalendarInfo(currentPeriod, refDate);
    const searchKeyword = (document.getElementById('search-tx')?.value || '').trim().toLowerCase();
    const filterType = document.getElementById('filter-type')?.value || 'all';

    const periodFiltered = filterTransactionsByPeriod(allTx, currentPeriod, refDate);
    const finalFiltered = periodFiltered.filter(tx => {
        const matchSearch = String(tx.title || '').toLowerCase().includes(searchKeyword);
        const matchType = filterType === 'all' || tx.type === filterType;
        return matchSearch && matchType;
    });

    const subtitleEl = document.getElementById('report-period-subtitle');
    if (subtitleEl) {
        subtitleEl.textContent = `${periodInfo.rangeText} • Menampilkan ${finalFiltered.length} dari ${periodFiltered.length} transaksi`;
    }

    // Ringkasan 50/30/20 periode aktif (konsisten dengan Dashboard)
    let periodIncome = 0;
    let needsTotal = 0;
    let wantsTotal = 0;
    let savingsTotal = 0;
    periodFiltered.forEach(t => {
        const amt = Number(t.amount) || 0;
        if (t.type === 'income') {
            periodIncome += amt;
        } else {
            const rule = normalizeCategoryRule(t.category_rule);
            if (rule === 'needs') needsTotal += amt;
            if (rule === 'wants') wantsTotal += amt;
            if (rule === 'savings') savingsTotal += amt;
        }
    });

    const amtNeedsEl = document.getElementById('report-amt-needs');
    const amtWantsEl = document.getElementById('report-amt-wants');
    const amtSavingsEl = document.getElementById('report-amt-savings');
    const pctNeedsEl = document.getElementById('report-pct-needs');
    const pctWantsEl = document.getElementById('report-pct-wants');
    const pctSavingsEl = document.getElementById('report-pct-savings');

    if (amtNeedsEl) amtNeedsEl.textContent = formatRupiah(needsTotal);
    if (amtWantsEl) amtWantsEl.textContent = formatRupiah(wantsTotal);
    if (amtSavingsEl) amtSavingsEl.textContent = formatRupiah(savingsTotal);
    if (pctNeedsEl) pctNeedsEl.textContent = periodIncome > 0 ? `${Math.round((needsTotal / periodIncome) * 100)}%` : '0%';
    if (pctWantsEl) pctWantsEl.textContent = periodIncome > 0 ? `${Math.round((wantsTotal / periodIncome) * 100)}%` : '0%';
    if (pctSavingsEl) pctSavingsEl.textContent = periodIncome > 0 ? `${Math.round((savingsTotal / periodIncome) * 100)}%` : '0%';

    let sumIn = 0;
    let sumOut = 0;
    finalFiltered.forEach(t => {
        if (t.type === 'income') sumIn += Number(t.amount) || 0;
        else sumOut += Number(t.amount) || 0;
    });

    const net = sumIn - sumOut;
    const summaryInEl = document.getElementById('report-summary-in');
    const summaryOutEl = document.getElementById('report-summary-out');
    const netEl = document.getElementById('report-summary-net');

    if (summaryInEl) summaryInEl.textContent = formatRupiah(sumIn);
    if (summaryOutEl) summaryOutEl.textContent = formatRupiah(sumOut);
    if (netEl) {
        netEl.textContent = formatRupiah(net);
        netEl.classList.toggle('text-red-600', net < 0);
        netEl.classList.toggle('text-slate-900', net >= 0);
    }

    const tbody = document.getElementById('tx-table-body');
    if (!tbody) return;

    if (finalFiltered.length === 0) {
        const emptyMessage = !DataService.getCurrentUser()
            ? 'Silakan masuk ke akun terlebih dahulu untuk melihat dan mencatat transaksi.'
            : (periodFiltered.length === 0
                ? `Belum ada transaksi pada ${periodInfo.rangeText}.`
                : 'Tidak ada transaksi yang cocok dengan pencarian atau filter jenis.');
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-sm text-slate-400">${escapeHtml(emptyMessage)}</td></tr>`;
        return;
    }

    const categoryBadge = {
        needs: '<span class="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-700 font-medium whitespace-nowrap">Kebutuhan (50%)</span>',
        wants: '<span class="px-2 py-1 text-xs rounded-full bg-amber-100 text-amber-700 font-medium whitespace-nowrap">Keinginan (30%)</span>',
        savings: '<span class="px-2 py-1 text-xs rounded-full bg-emerald-100 text-emerald-700 font-medium whitespace-nowrap">Tabungan (20%)</span>'
    };

    tbody.innerHTML = finalFiltered.map(tx => {
        const normalizedRule = normalizeCategoryRule(tx.category_rule);
        const safeId = Number(tx.id) || 0;
        const safeAmount = Number(tx.amount) || 0;
        const isIncome = tx.type === 'income';

        return `
            <tr class="border-b border-slate-100 hover:bg-slate-50/80 transition-colors">
                <td class="py-3 px-4 text-sm text-slate-600 whitespace-nowrap tabular-nums">${escapeHtml(tx.transaction_date)}</td>
                <td class="py-3 px-4 font-medium text-slate-800">${escapeHtml(tx.title)}</td>
                <td class="py-3 px-4 whitespace-nowrap">
                    ${isIncome
                ? '<span class="px-2 py-1 text-xs rounded-full bg-emerald-100 text-emerald-700 font-semibold">Pemasukan</span>'
                : '<span class="px-2 py-1 text-xs rounded-full bg-red-100 text-red-700 font-semibold">Pengeluaran</span>'}
                </td>
                <td class="py-3 px-4">${isIncome ? '<span class="text-xs text-slate-400">Tidak berlaku</span>' : (categoryBadge[normalizedRule] || '-')}</td>
                <td class="py-3 px-4 text-right font-bold whitespace-nowrap tabular-nums ${isIncome ? 'text-emerald-600' : 'text-red-600'}">
                    ${isIncome ? '+' : '-'} ${formatRupiah(safeAmount)}
                </td>
                <td class="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    <button onclick="editTransaction(${safeId})" class="text-xs text-blue-600 hover:text-blue-800 hover:underline font-semibold">Edit</button>
                    <button onclick="removeTransaction(${safeId})" class="text-xs text-red-600 hover:text-red-800 hover:underline font-semibold">Hapus</button>
                </td>
            </tr>
        `;
    }).join('');
}

async function handleTransactionSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('tx-id')?.value || '';
    const transaction_date = document.getElementById('tx-date')?.value || '';
    const title = (document.getElementById('tx-title')?.value || '').trim();
    const type = document.getElementById('tx-type')?.value || 'expense';
    const category_rule = type === 'income' ? null : normalizeCategoryRule(document.getElementById('tx-category')?.value);
    const amount = Number(document.getElementById('tx-amount')?.value);

    if (!title || !Number.isFinite(amount) || amount <= 0) return;

    try {
        await DataService.saveTransaction({
            id: id ? Number(id) : null,
            transaction_date,
            title,
            type,
            category_rule,
            amount
        });
        resetTransactionForm();
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

function editTransaction(id) {
    const tx = (DataService.getTransactions() || []).find(t => Number(t.id) === Number(id));
    if (!tx) return;

    const idEl = document.getElementById('tx-id');
    const dateEl = document.getElementById('tx-date');
    const titleEl = document.getElementById('tx-title');
    const typeEl = document.getElementById('tx-type');
    const catEl = document.getElementById('tx-category');
    const amountEl = document.getElementById('tx-amount');
    const submitBtn = document.getElementById('tx-submit-btn');

    if (idEl) idEl.value = tx.id;
    if (dateEl) dateEl.value = tx.transaction_date;
    if (titleEl) titleEl.value = tx.title;
    if (typeEl) typeEl.value = tx.type;
    if (catEl) catEl.value = normalizeCategoryRule(tx.category_rule) || 'needs';
    syncTransactionCategoryState();
    if (amountEl) amountEl.value = tx.amount;
    if (submitBtn) submitBtn.textContent = 'Perbarui Transaksi';
    switchTab('laporan');
}

function resetTransactionForm() {
    const idEl = document.getElementById('tx-id');
    const dateEl = document.getElementById('tx-date');
    const titleEl = document.getElementById('tx-title');
    const typeEl = document.getElementById('tx-type');
    const catEl = document.getElementById('tx-category');
    const amountEl = document.getElementById('tx-amount');
    const submitBtn = document.getElementById('tx-submit-btn');

    if (idEl) idEl.value = '';
    if (dateEl) dateEl.value = getLocalDateString();
    if (titleEl) titleEl.value = '';
    if (typeEl) typeEl.value = 'expense';
    if (catEl) catEl.value = 'needs';
    syncTransactionCategoryState();
    if (amountEl) amountEl.value = '';
    if (submitBtn) submitBtn.textContent = '+ Simpan Transaksi';
}

async function removeTransaction(id) {
    if (!confirm('Hapus transaksi ini?')) return;
    try {
        await DataService.deleteTransaction(id);
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

// Skill 2: Dynamic Saving Goals Calculator & Auto-Recalculate
function calculateLiveGoalPreview() {
    const target = Number(document.getElementById('goal-target')?.value) || 0;
    const current = Number(document.getElementById('goal-current')?.value) || 0;
    const duration = Number(document.getElementById('goal-duration')?.value) || 1;
    const unit = document.getElementById('goal-unit')?.value || 'hari';

    let totalDays = duration;
    if (unit === 'minggu') totalDays = duration * 7;
    if (unit === 'bulan') totalDays = duration * 30;

    const remainingAmount = Math.max(0, target - current);
    const dailySaving = totalDays > 0 ? Math.ceil(remainingAmount / totalDays) : 0;

    const daysEl = document.getElementById('goal-preview-days');
    const dailyEl = document.getElementById('goal-preview-daily');
    if (daysEl) daysEl.textContent = `${totalDays} Hari`;
    if (dailyEl) dailyEl.textContent = `${formatRupiah(dailySaving)} / hari`;
}

async function handleGoalSubmit(e) {
    e.preventDefault();
    const item_name = (document.getElementById('goal-name')?.value || '').trim();
    const target_amount = Number(document.getElementById('goal-target')?.value);
    const current_amount = Number(document.getElementById('goal-current')?.value) || 0;
    const duration = Number(document.getElementById('goal-duration')?.value);
    const unit = document.getElementById('goal-unit')?.value || 'hari';

    if (!item_name || !Number.isFinite(target_amount) || target_amount <= 0 || !Number.isFinite(duration) || duration <= 0) return;

    let total_days = duration;
    if (unit === 'minggu') total_days = duration * 7;
    if (unit === 'bulan') total_days = duration * 30;

    try {
        await DataService.saveGoal({
            item_name,
            target_amount,
            current_amount,
            total_days,
            remaining_days: total_days,
            missed_days: 0,
            unit_label: `${duration} ${unit.charAt(0).toUpperCase() + unit.slice(1)} (${total_days} Hari)`,
            status: current_amount >= target_amount ? 'completed' : 'active'
        });
        const formEl = document.getElementById('goal-form');
        if (formEl) formEl.reset();
        calculateLiveGoalPreview();
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

async function depositToGoal(id) {
    const goals = DataService.getGoals() || [];
    const g = goals.find(item => Number(item.id) === Number(id));
    if (!g) return;

    const remainingMoney = Math.max(0, Number(g.target_amount) - Number(g.current_amount));
    const suggestedDaily = Number(g.remaining_days) > 0 ? Math.ceil(remainingMoney / Number(g.remaining_days)) : remainingMoney;

    const input = prompt(`Masukkan nominal setoran tabungan untuk "${g.item_name}" (Rekomendasi harian: Rp ${suggestedDaily}):`, suggestedDaily);
    if (input === null) return;
    const amount = Number(input);
    if (isNaN(amount) || amount <= 0) return;

    try {
        await DataService.depositToGoal(id, amount);
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

async function simulateMissedDay(id) {
    try {
        await DataService.simulateMissedDay(id);
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

async function removeGoal(id) {
    if (!confirm('Hapus target tabungan ini beserta catatan setoran terkait?')) return;
    try {
        await DataService.deleteGoal(id);
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

// Render daftar target barang & perhitungan tabungan harian otomatis
function renderGoals() {
    const goals = DataService.getGoals() || [];
    const container = document.getElementById('goals-container');
    if (!container) return;

    if (goals.length === 0) {
        container.innerHTML = `<div class="col-span-full bg-white p-8 rounded-2xl text-center text-slate-400 border border-slate-200">Belum ada target barang. Silakan tambahkan melalui kalkulator di atas.</div>`;
        return;
    }

    container.innerHTML = goals.map(g => {
        const targetAmount = Number(g.target_amount) || 0;
        const currentAmount = Number(g.current_amount) || 0;
        const remainingDays = Number(g.remaining_days) || 0;
        const totalDays = Number(g.total_days) || 0;
        const missedDays = Number(g.missed_days) || 0;
        const goalId = Number(g.id) || 0;

        const percent = targetAmount > 0
            ? Math.min(100, Math.round((currentAmount / targetAmount) * 100))
            : 0;
        const remainingMoney = Math.max(0, targetAmount - currentAmount);
        const dailyRequired = remainingDays > 0 ? Math.ceil(remainingMoney / remainingDays) : remainingMoney;
        const initialDaily = totalDays > 0 ? Math.ceil(targetAmount / totalDays) : dailyRequired;

        const safeItemName = escapeHtml(g.item_name);
        const safeUnitLabel = escapeHtml(g.unit_label);

        return `
            <div class="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between gap-4">
                <div>
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${percent >= 100 ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}">
                                ${percent >= 100 ? 'Tercapai!' : `Tenggat Awal: ${safeUnitLabel}`}
                            </span>
                            <h3 class="text-lg font-bold text-slate-800 mt-2">${safeItemName}</h3>
                        </div>
                        <button onclick="removeGoal(${goalId})" class="text-xs text-slate-400 hover:text-red-600">Hapus</button>
                    </div>

                    <div class="mt-4">
                        <div class="flex justify-between text-sm font-medium mb-1">
                            <span class="text-emerald-600 font-bold">${formatRupiah(currentAmount)}</span>
                            <span class="text-slate-500">dari ${formatRupiah(targetAmount)} (${percent}%)</span>
                        </div>
                        <div class="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                            <div class="bg-emerald-500 h-full rounded-full transition-all duration-300" style="width: ${percent}%"></div>
                        </div>
                    </div>

                    <div class="mt-4 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-sm space-y-1.5">
                        <div class="flex justify-between">
                            <span class="text-slate-500">Kekurangan Dana:</span>
                            <span class="font-semibold text-slate-800">${formatRupiah(remainingMoney)}</span>
                        </div>
                        <div class="flex justify-between">
                            <span class="text-slate-500">Sisa Waktu:</span>
                            <span class="font-semibold text-slate-800">${remainingDays} Hari lagi</span>
                        </div>
                        <div class="flex justify-between items-center pt-1 border-t border-slate-200">
                            <span class="text-slate-700 font-medium">Wajib Disisihkan / Hari:</span>
                            <span class="text-base font-extrabold text-emerald-600">${formatRupiah(dailyRequired)}</span>
                        </div>
                        ${missedDays > 0 ? `
                            <p class="text-xs text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200 mt-2">
                                <strong>Auto-Recalculate Aktif:</strong> Anda melewatkan <strong>${missedDays} hari</strong> menabung. Beban harian disesuaikan otomatis dari ${formatRupiah(initialDaily)} menjadi <strong>${formatRupiah(dailyRequired)}/hari</strong> (atau mundurkan tenggat ${missedDays} hari).
                            </p>
                        ` : ''}
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 pt-2">
                    <button onclick="depositToGoal(${goalId})" ${percent >= 100 ? 'disabled' : ''} class="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold py-2.5 px-3 rounded-xl transition">
                        + Setor Tabungan Hari Ini
                    </button>
                    <button onclick="simulateMissedDay(${goalId})" ${percent >= 100 ? 'disabled' : ''} class="bg-amber-100 hover:bg-amber-200 disabled:opacity-40 text-amber-800 text-xs font-semibold py-2.5 px-3 rounded-xl transition" title="Simulasikan jika hari ini lupa menabung">
                        Simulasi Absen 1 Hari
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// Skill 3: Interactive 50/30/20 Simulator
function updateInteractiveSimulator() {
    const income = Number(document.getElementById('sim-income')?.value) || 0;
    const pNeeds = Number(document.getElementById('sim-slider-needs')?.value) || 0;
    const pWants = Number(document.getElementById('sim-slider-wants')?.value) || 0;
    const pSavings = Math.max(0, 100 - pNeeds - pWants);

    const labelNeedsEl = document.getElementById('sim-label-needs');
    const labelWantsEl = document.getElementById('sim-label-wants');
    const labelSavingsEl = document.getElementById('sim-label-savings');

    if (labelNeedsEl) labelNeedsEl.textContent = `${pNeeds}%`;
    if (labelWantsEl) labelWantsEl.textContent = `${pWants}%`;
    if (labelSavingsEl) labelSavingsEl.textContent = `${pSavings}%`;

    const amtNeeds = Math.round((income * pNeeds) / 100);
    const amtWants = Math.round((income * pWants) / 100);
    const amtSavings = Math.round((income * pSavings) / 100);

    const amtNeedsEl = document.getElementById('sim-amt-needs');
    const amtWantsEl = document.getElementById('sim-amt-wants');
    const amtSavingsEl = document.getElementById('sim-amt-savings');

    if (amtNeedsEl) amtNeedsEl.textContent = formatRupiah(amtNeeds);
    if (amtWantsEl) amtWantsEl.textContent = formatRupiah(amtWants);
    if (amtSavingsEl) amtSavingsEl.textContent = formatRupiah(amtSavings);

    const feedbackEl = document.getElementById('sim-feedback');
    if (!feedbackEl) return;

    if (pNeeds + pWants > 100) {
        feedbackEl.className = 'p-4 rounded-xl text-sm font-medium bg-red-50 text-red-800 border border-red-200';
        feedbackEl.textContent = 'Peringatan: Persentase Kebutuhan + Keinginan melebihi 100%, sehingga porsi Tabungan ditekan menjadi 0%. Kurangi salah satu pos agar tabungan tetap aman.';
    } else if (pSavings < 20) {
        feedbackEl.className = 'p-4 rounded-xl text-sm font-medium bg-amber-50 text-amber-800 border border-amber-200';
        feedbackEl.textContent = `Perhatian: Porsi tabungan Anda ${pSavings}% (di bawah anjuran ideal 20%). Pertimbangkan menekan pos Keinginan (${pWants}%) demi ketahanan dana darurat & target barang.`;
    } else if (pNeeds > 50) {
        feedbackEl.className = 'p-4 rounded-xl text-sm font-medium bg-blue-50 text-blue-800 border border-blue-200';
        feedbackEl.textContent = `Catatan: Tabungan Anda sudah sehat (${pSavings}%), namun Kebutuhan pokok (${pNeeds}%) di atas 50%. Evaluasi tagihan rutin bulanan agar lebih efisien.`;
    } else {
        feedbackEl.className = 'p-4 rounded-xl text-sm font-medium bg-emerald-50 text-emerald-800 border border-emerald-200';
        feedbackEl.textContent = `Komposisi Ideal! Alokasi Anda selaras dengan prinsip 50/30/20 (Kebutuhan ${pNeeds}%, Keinginan ${pWants}%, Tabungan ${pSavings}%).`;
    }
}

async function saveInteractiveSimulator() {
    if (!DataService.getCurrentUser()) {
        alert('Silakan masuk ke akun terlebih dahulu untuk menyimpan simulasi.');
        openAuthModal();
        return;
    }
    const pemasukan = Number(document.getElementById('sim-income').value);
    const pctNeeds = Number(document.getElementById('sim-slider-needs').value);
    const pctWants = Number(document.getElementById('sim-slider-wants').value);
    const pctSavings = 100 - pctNeeds - pctWants;
    if (!Number.isFinite(pemasukan) || pemasukan <= 0 || pctSavings < 0) {
        alert('Periksa pemasukan dan pembagian persentase. Total kebutuhan dan keinginan tidak boleh melebihi 100%.');
        return;
    }
    try {
        await DataService.saveBudgetSimulation({ pemasukan, pct_needs: pctNeeds, pct_wants: pctWants, pct_savings: pctSavings });
        alert('Simulasi berhasil disimpan ke akun Anda.');
    } catch (error) { alert(error.message); }
}

async function chooseCaseStudy(option) {
    const box = document.getElementById('case-study-result');
    box.classList.remove('hidden');
    if (option === 'A') {
        box.className = 'mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm';
        box.innerHTML = `
            <strong>Dampak Pilihan A (Beli Sepatu Diskon Rp 450.000 Sekarang):</strong><br>
            Saldo darurat Anda berkurang drastis. Saat minggu depan laptop Anda butuh servis mendadak Rp 300.000, Anda terpaksa berutang atau mengambil jatah makan harian. Ini adalah contoh <em>Impulsive Buying</em> karena tergiur label diskon.
        `;
    } else {
        box.className = 'mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm';
        box.innerHTML = `
            <strong>Dampak Pilihan B (Tahan Diri & Masukkan ke Pos Tabungan Barang):</strong><br>
            Keputusan tepat! Anda menerapkan prinsip <em>Delayed Gratification</em> (menunda kesenangan sesaat). Saldo tetap aman untuk kebutuhan kuliah/kerja, dan jika sepatu tersebut memang benar-benar dibutuhkan, Anda bisa membelinya bulan depan lewat Kalkulator Target Barang tanpa mengganggu arus kas.
        `;
    }
    if (DataService.getCurrentUser()) {
        try { await DataService.saveCaseResponse(1, option === 'A' ? 1 : 2); }
        catch (error) { console.error('Respons studi kasus belum tersimpan:', error); }
    }
}

let lastSavedQuizSignature = '';

const QUIZ_QUESTIONS = [
    {
        q: "1. Dalam metode pengelolaan keuangan 50/30/20, berapakah porsi minimal yang disarankan untuk Tabungan & Investasi?",
        options: ["10% dari pemasukan", "20% dari pemasukan", "50% dari pemasukan"],
        correct: 1,
        explanation: "Metode 50/30/20 membagi uang menjadi 50% Kebutuhan Pokok, 30% Keinginan, dan 20% Tabungan/Investasi."
    },
    {
        q: "2. Apa yang dimaksud dengan prinsip 'Pay Yourself First' dalam menabung?",
        options: [
            "Membeli barang keinginan sendiri terlebih dahulu baru menabung sisanya",
            "Menyisihkan uang tabungan langsung di awal saat menerima gaji/uang saku",
            "Meminjam uang teman untuk ditabung"
        ],
        correct: 1,
        explanation: "Pay Yourself First berarti mengamankan persentase tabungan tepat saat uang diterima, bukan menunggu sisa uang di akhir bulan."
    },
    {
        q: "3. Jika Anda ingin membeli barang seharga Rp 1.500.000 dalam waktu 1 Bulan (30 hari) dan saat ini sudah terkumpul Rp 300.000, berapa uang yang wajib disisihkan per hari?",
        options: ["Rp 30.000 / hari", "Rp 40.000 / hari", "Rp 50.000 / hari"],
        correct: 1,
        explanation: "Kekurangan dana = Rp 1.500.000 - Rp 300.000 = Rp 1.200.000. Dibagi 30 hari = Rp 40.000 per hari."
    }
];

function renderQuiz() {
    const container = document.getElementById('quiz-container');
    container.innerHTML = QUIZ_QUESTIONS.map((item, qIdx) => `
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p class="font-semibold text-slate-800 text-sm">${item.q}</p>
            <div class="space-y-1.5">
                ${item.options.map((opt, oIdx) => `
                    <label class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer p-2 rounded-lg hover:bg-white">
                        <input type="radio" name="quiz_q_${qIdx}" value="${oIdx}" onchange="checkSingleQuizAnswer(${qIdx}, ${oIdx})" class="text-blue-600">
                        <span>${opt}</span>
                    </label>
                `).join('')}
            </div>
            <div id="quiz-feedback-${qIdx}" class="hidden text-xs p-2.5 rounded-lg mt-2"></div>
        </div>
    `).join('');
}

function checkSingleQuizAnswer(qIdx, selectedIdx) {
    const item = QUIZ_QUESTIONS[qIdx];
    const fb = document.getElementById(`quiz-feedback-${qIdx}`);
    fb.classList.remove('hidden');
    if (selectedIdx === item.correct) {
        fb.className = 'text-xs p-2.5 rounded-lg mt-2 bg-emerald-100 text-emerald-900 font-medium';
        fb.innerHTML = `✅ <strong>Benar!</strong> ${item.explanation}`;
    } else {
        fb.className = 'text-xs p-2.5 rounded-lg mt-2 bg-red-100 text-red-900 font-medium';
        fb.innerHTML = `❌ <strong>Kurang Tepat.</strong> ${item.explanation}`;
    }
    calculateTotalQuizScore();
}

async function calculateTotalQuizScore() {
    let correctCount = 0;
    const answers = [];
    let allAnswered = true;
    QUIZ_QUESTIONS.forEach((item, qIdx) => {
        const checked = document.querySelector(`input[name="quiz_q_${qIdx}"]:checked`);
        if (!checked) { allAnswered = false; return; }
        const selected = Number(checked.value);
        if (selected === item.correct) correctCount++;
        // ID opsi mengikuti seed quiz_options: tiga opsi berurutan untuk tiap soal.
        answers.push({ question_id: qIdx + 1, option_id: (qIdx * 3) + selected + 1 });
    });
    const score = Math.round((correctCount / QUIZ_QUESTIONS.length) * 100);
    document.getElementById('quiz-score-badge').textContent = `Skor Kuis: ${score}/100`;
    if (!allAnswered || !DataService.getCurrentUser()) return;
    const signature = answers.map(answer => `${answer.question_id}:${answer.option_id}`).join('|');
    if (signature === lastSavedQuizSignature) return;
    try {
        await DataService.saveQuizAttempt({
            jumlah_soal: QUIZ_QUESTIONS.length, jumlah_benar: correctCount,
            skor: score, answers, module_id: 1
        });
        lastSavedQuizSignature = signature;
    } catch (error) {
        console.error('Gagal menyimpan hasil kuis:', error);
        alert(`Hasil kuis belum tersimpan: ${error.message}`);
    }
}


// Authentication UI & Session Handlers (Tabel `users` ERD)
function renderUserProfileHeader() {
    const user = DataService.getCurrentUser();
    const badgeEl = document.getElementById('header-user-badge');
    const nameEl = document.getElementById('header-user-name');
    const emailEl = document.getElementById('header-user-email');
    const roleEl = document.getElementById('header-user-role');
    const authBtn = document.getElementById('header-auth-btn');
    const logoutBtn = document.getElementById('header-logout-btn');

    if (user) {
        if (badgeEl) badgeEl.textContent = (user.nama || 'U').charAt(0).toUpperCase();
        if (nameEl) nameEl.textContent = user.nama || 'Pengguna';
        if (emailEl) emailEl.textContent = user.email || '';
        if (roleEl) {
            roleEl.textContent = (user.role || 'user').toUpperCase();
            roleEl.className = user.role === 'admin'
                ? 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 uppercase'
                : 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase';
        }
        if (authBtn) authBtn.textContent = 'Akun';
        if (logoutBtn) logoutBtn.classList.remove('hidden');
    } else {
        if (badgeEl) badgeEl.textContent = '?';
        if (nameEl) nameEl.textContent = 'Tamu (Belum Masuk)';
        if (emailEl) emailEl.textContent = 'Masuk untuk menyimpan data ke database';
        if (roleEl) {
            roleEl.textContent = 'GUEST';
            roleEl.className = 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 uppercase';
        }
        if (authBtn) authBtn.textContent = 'Masuk / Daftar';
        if (logoutBtn) logoutBtn.classList.add('hidden');
    }
}

function openAuthModal() {
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeAuthModal() {
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function switchModalAuthTab(mode) {
    const alertBox = document.getElementById('modal-auth-alert');
    if (alertBox) alertBox.classList.add('hidden');
    const fLogin = document.getElementById('modal-form-login');
    const fReg = document.getElementById('modal-form-register');
    const bLogin = document.getElementById('modal-tab-login');
    const bReg = document.getElementById('modal-tab-register');

    if (mode === 'login') {
        fLogin.classList.remove('hidden');
        fReg.classList.add('hidden');
        bLogin.className = 'flex-1 py-2 text-xs font-bold rounded-lg bg-slate-900 text-white';
        bReg.className = 'flex-1 py-2 text-xs font-bold rounded-lg text-slate-600';
    } else {
        fLogin.classList.add('hidden');
        fReg.classList.remove('hidden');
        bReg.className = 'flex-1 py-2 text-xs font-bold rounded-lg bg-slate-900 text-white';
        bLogin.className = 'flex-1 py-2 text-xs font-bold rounded-lg text-slate-600';
    }
}

async function submitModalLogin(e) {
    e.preventDefault();
    const email = document.getElementById('modal-login-email')?.value || '';
    const pass = document.getElementById('modal-login-password')?.value || '';
    const alertBox = document.getElementById('modal-auth-alert');

    try {
        const res = await DataService.login(email, pass);
        if (!alertBox) return;
        alertBox.classList.remove('hidden');

        if (res && res.success) {
            alertBox.className = 'mb-3 p-3 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200';
            alertBox.textContent = `Selamat datang kembali, ${res.user.nama}!`;
            renderUserProfileHeader();
            renderAll();
            setTimeout(() => closeAuthModal(), 600);
        } else {
            alertBox.className = 'mb-3 p-3 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200';
            alertBox.textContent = (res && res.message) || 'Gagal masuk.';
        }
    } catch (error) {
        if (!alertBox) return;
        alertBox.classList.remove('hidden');
        alertBox.className = 'mb-3 p-3 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200';
        alertBox.textContent = error.message || 'Terjadi kesalahan saat masuk.';
    }
}

async function submitModalRegister(e) {
    e.preventDefault();
    const nama = document.getElementById('modal-reg-nama')?.value || '';
    const email = document.getElementById('modal-reg-email')?.value || '';
    const password = document.getElementById('modal-reg-password')?.value || '';
    const alertBox = document.getElementById('modal-auth-alert');

    try {
        const res = await DataService.register({ nama, email, password });
        if (!alertBox) return;
        alertBox.classList.remove('hidden');

        if (res && res.success) {
            alertBox.className = 'mb-3 p-3 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200';
            alertBox.textContent = `Akun ${res.user.nama} berhasil dibuat & aktif!`;
            renderUserProfileHeader();
            renderAll();
            setTimeout(() => closeAuthModal(), 700);
        } else {
            alertBox.className = 'mb-3 p-3 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200';
            alertBox.textContent = (res && res.message) || 'Gagal mendaftar.';
        }
    } catch (error) {
        if (!alertBox) return;
        alertBox.classList.remove('hidden');
        alertBox.className = 'mb-3 p-3 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200';
        alertBox.textContent = error.message || 'Terjadi kesalahan saat mendaftar.';
    }
}

async function handleLogoutClick(e) {
    if (e) e.preventDefault();
    try {
        await DataService.logout();
        renderUserProfileHeader();
        renderAll();
    } catch (error) {
        alert(error.message);
    }
}

function renderAll() {
    renderUserProfileHeader();
    renderDashboard();
    renderTransactionsTable();
    renderGoals();
}

document.addEventListener('DOMContentLoaded', async () => {
    try { await DataService.init(); }
    catch (error) { console.error('Gagal memuat data:', error); }
    const dateFilter = document.getElementById('filter-date');
    if (dateFilter) dateFilter.value = getLocalDateString();
    const txDate = document.getElementById('tx-date');
    if (txDate) txDate.value = getLocalDateString();
    syncTransactionCategoryState();
    renderQuiz();
    updateInteractiveSimulator();
    calculateLiveGoalPreview();
    renderAll();
});
