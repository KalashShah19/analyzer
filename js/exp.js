// Auto-fill today's date
const dateInput = document.getElementById("date");
const today = new Date().toISOString().split("T")[0];
dateInput.value = today;

const outputBox = document.getElementById("output");

// Convert yyyy-mm-dd → dd/mm/yyyy
function formatDate(dateString) {
    const [year, month, day] = dateString.split("-");
    const shortYear = year.slice(-2);
    return `${day}/${month}/${shortYear}`;
}

document.getElementById("expenses").addEventListener("submit", function (e) {
    e.preventDefault();

    const name = document.getElementById("name").value;
    const date = formatDate(dateInput.value);
    const category = document.getElementById("category").value;
    const amount = document.getElementById("amount").value;

    const formatted = `${amount} - ${name}, ${category} ( ${date} )`;

    // Display output
    outputBox.textContent = formatted;
    outputBox.style.display = "block";

    // Silent clipboard copy
    navigator.clipboard.writeText(formatted);

    // Save to shared localStorage memory
    try {
        const STORAGE_KEY = 'analyzer_expenses_data';
        const existing = localStorage.getItem(STORAGE_KEY) || '';
        const updated = existing.trim() ? existing.trim() + '\n' + formatted : formatted;
        localStorage.setItem(STORAGE_KEY, updated);
    } catch (err) {
        console.warn('Could not save to localStorage:', err);
    }
});