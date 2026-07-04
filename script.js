// script.js
// ----- Storage key -----
const STORAGE_KEY = 'budgetTrackerAppData';

// ----- Default data -----
const defaultData = {
  transactions: [
    { id: 1, description: 'Salary', amount: 3200, category: 'Income', type: 'income' },
    { id: 2, description: 'Groceries', amount: 85.5, category: 'Food', type: 'expense' },
    { id: 3, description: 'Bus pass', amount: 45, category: 'Transport', type: 'expense' },
    { id: 4, description: 'Netflix', amount: 15.99, category: 'Entertainment', type: 'expense' },
    { id: 5, description: 'Electric bill', amount: 62, category: 'Bills', type: 'expense' },
  ],
  budgetLimit: 200,
};

// ----- State -----
let transactions = [];
let budgetLimit = 200;
let nextId = 100;

// Chart instance
let chartInstance = null;

// DOM refs
const descInput = document.getElementById('descInput');
const amountInput = document.getElementById('amountInput');
const categorySelect = document.getElementById('categorySelect');
const totalIncomeEl = document.getElementById('totalIncome');
const totalExpenseEl = document.getElementById('totalExpense');
const balanceEl = document.getElementById('balance');
const transactionListEl = document.getElementById('transactionList');
const budgetLimitInput = document.getElementById('budgetLimitInput');
const alertBanner = document.getElementById('alertBanner');
const alertMessage = document.getElementById('alertMessage');
const chartLegend = document.getElementById('chartLegend');
const categoryBreakdownEl = document.getElementById('categoryBreakdown');

// ----- Helpers -----
function formatCurrency(amount) {
  return '$' + amount.toFixed(2);
}

// ----- Save to localStorage -----
function saveToStorage() {
  const data = { transactions, budgetLimit };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// ----- Load from localStorage -----
function loadFromStorage() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed.transactions && Array.isArray(parsed.transactions)) {
        transactions = parsed.transactions;
        let maxId = 0;
        transactions.forEach(t => { if (t.id > maxId) maxId = t.id; });
        nextId = maxId + 1;
      }
      if (typeof parsed.budgetLimit === 'number') {
        budgetLimit = parsed.budgetLimit;
        budgetLimitInput.value = budgetLimit;
      }
      return true;
    } catch (e) { /* ignore */ }
  }
  return false;
}

// ----- Reset to default -----
function resetToDefault() {
  transactions = defaultData.transactions.map(t => ({ ...t }));
  nextId = 100;
  budgetLimit = defaultData.budgetLimit;
  budgetLimitInput.value = budgetLimit;
  saveToStorage();
  renderAll();
}

// ----- Add transaction -----
function addTransaction(description, amount, category, type) {
  const trimmedDesc = description.trim() || 'Untitled';
  if (isNaN(amount) || amount <= 0) {
    alert('Please enter a valid positive amount.');
    return false;
  }
  const newTx = {
    id: nextId++,
    description: trimmedDesc,
    amount: parseFloat(amount),
    category: category || 'Other',
    type: type,
  };
  transactions.push(newTx);
  saveToStorage();
  renderAll();
  return true;
}

// ----- Delete transaction -----
function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveToStorage();
  renderAll();
}

// ----- Clear all -----
function clearAll() {
  if (transactions.length === 0) return;
  if (confirm('Delete all transactions?')) {
    transactions = [];
    saveToStorage();
    renderAll();
  }
}

// ----- Compute totals -----
function computeTotals() {
  let income = 0, expense = 0;
  transactions.forEach(t => {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  });
  return { income, expense, balance: income - expense };
}

// ----- Check budget alert -----
function checkBudgetAlert(expenseTotal) {
  if (budgetLimit > 0 && expenseTotal > budgetLimit) {
    alertBanner.classList.remove('hidden');
    alertMessage.textContent = `⚠️ You exceeded your monthly budget of $${budgetLimit.toFixed(2)} (spent $${expenseTotal.toFixed(2)})`;
  } else {
    alertBanner.classList.add('hidden');
  }
}

// ----- Render transactions list -----
function renderTransactions() {
  if (transactions.length === 0) {
    transactionListEl.innerHTML = `<div style="padding:1rem; color:#6b85a0; text-align:center;">No transactions yet.</div>`;
    return;
  }
  const sorted = [...transactions].reverse();
  let html = '';
  sorted.forEach(t => {
    const sign = t.type === 'income' ? '+' : '-';
    const cls = t.type === 'income' ? 'income' : 'expense';
    html += `
      <div class="transaction-item">
        <div><span style="font-weight:500;">${t.description}</span> <span class="tx-category">${t.category}</span></div>
        <div>
          <span class="tx-amount ${cls}">${sign}${t.amount.toFixed(2)}</span>
          <button class="tx-delete" data-id="${t.id}" title="Delete">✕</button>
        </div>
      </div>
    `;
  });
  transactionListEl.innerHTML = html;
  document.querySelectorAll('.tx-delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = Number(btn.dataset.id);
      deleteTransaction(id);
    });
  });
}

// ----- Update summary numbers -----
function updateSummary() {
  const { income, expense, balance } = computeTotals();
  totalIncomeEl.textContent = formatCurrency(income);
  totalExpenseEl.textContent = formatCurrency(expense);
  balanceEl.textContent = formatCurrency(balance);
  checkBudgetAlert(expense);
  return { income, expense, balance };
}

// ----- Render category breakdown (text) -----
function renderCategoryBreakdown() {
  const expenseMap = {};
  transactions.filter(t => t.type === 'expense').forEach(t => {
    const cat = t.category || 'Other';
    expenseMap[cat] = (expenseMap[cat] || 0) + t.amount;
  });
  const entries = Object.entries(expenseMap);
  if (entries.length === 0) {
    categoryBreakdownEl.innerHTML = '<span style="color:#6b85a0;">No expenses</span>';
    return;
  }
  let html = '';
  entries.sort((a,b) => b[1] - a[1]);
  entries.forEach(([cat, total]) => {
    html += `<span style="background:#eef3fa; padding:0.2rem 0.8rem; border-radius:40px; font-size:0.8rem;">${cat}: ${formatCurrency(total)}</span>`;
  });
  categoryBreakdownEl.innerHTML = html;
}

// ----- Render chart (using Chart.js) -----
function renderChart() {
  const ctx = document.getElementById('spendingChart').getContext('2d');
  const expenseMap = {};
  transactions.filter(t => t.type === 'expense').forEach(t => {
    const cat = t.category || 'Other';
    expenseMap[cat] = (expenseMap[cat] || 0) + t.amount;
  });
  const categories = Object.keys(expenseMap);
  const values = Object.values(expenseMap);
  const totalExpense = values.reduce((a,b) => a + b, 0);

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  if (categories.length === 0) {
    chartLegend.textContent = 'No expenses this month';
    chartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: { labels: ['No data'], datasets: [{ data: [1], backgroundColor: ['#e0e7ef'] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
    return;
  }

  chartLegend.textContent = `Total spending: ${formatCurrency(totalExpense)}`;

  const colors = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];
  const bgColors = categories.map((_, i) => colors[i % colors.length]);

  chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: categories,
      datasets: [{
        data: values,
        backgroundColor: bgColors,
        borderWidth: 2,
        borderColor: '#f9faff',
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
      },
      cutout: '65%',
    }
  });
}

// ----- Render everything -----
function renderAll() {
  renderTransactions();
  updateSummary();
  renderCategoryBreakdown();
  renderChart();
}

// ----- Set budget limit -----
function setBudgetLimit() {
  const val = parseFloat(budgetLimitInput.value);
  if (!isNaN(val) && val >= 0) {
    budgetLimit = val;
    saveToStorage();
    const { expense } = computeTotals();
    checkBudgetAlert(expense);
    renderAll();
  } else {
    alert('Please enter a valid budget limit (0 or more).');
  }
}

// ----- Init -----
function init() {
  const loaded = loadFromStorage();
  if (!loaded) {
    transactions = defaultData.transactions.map(t => ({ ...t }));
    budgetLimit = defaultData.budgetLimit;
    budgetLimitInput.value = budgetLimit;
    nextId = 100;
    saveToStorage();
  } else {
    budgetLimitInput.value = budgetLimit;
    let maxId = 0;
    transactions.forEach(t => { if (t.id > maxId) maxId = t.id; });
    nextId = maxId + 1;
  }

  document.getElementById('addIncomeBtn').addEventListener('click', () => {
    const desc = descInput.value;
    const amount = parseFloat(amountInput.value);
    const category = categorySelect.value;
    addTransaction(desc, amount, category, 'income');
  });
  document.getElementById('addExpenseBtn').addEventListener('click', () => {
    const desc = descInput.value;
    const amount = parseFloat(amountInput.value);
    const category = categorySelect.value;
    addTransaction(desc, amount, category, 'expense');
  });
  document.getElementById('setBudgetBtn').addEventListener('click', setBudgetLimit);
  document.getElementById('clearAllBtn').addEventListener('click', clearAll);
  document.getElementById('resetDemoBtn').addEventListener('click', resetToDefault);

  renderAll();
}

// Start the app
init();