/**
 * Converts an array of JSON objects to a CSV string and triggers a browser download.
 * @param {Array} data - Array of objects to export.
 * @param {string} filename - The desired filename (e.g., 'report.csv')
 */
export const exportToCSV = (data, filename) => {
    if (!data || !data.length) {
        return; // Nothing to export
    }

    // Get headers from first object keys
    const headers = Object.keys(data[0]);

    // Build the CSV string
    const csvRows = [];

    // 1. Add Header row
    csvRows.push(headers.join(','));

    // 2. Add Data rows
    for (const row of data) {
        const values = headers.map(header => {
            const escaped = ('' + row[header]).replace(/"/g, '\\"');
            return `"${escaped}"`;
        });
        csvRows.push(values.join(','));
    }

    // Assemble file content
    const csvContent = "data:text/csv;charset=utf-8," + csvRows.join('\n');
    const encodedUri = encodeURI(csvContent);

    // Create hidden anchor to trigger download
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", filename);

    // Append, Click, Remove
    document.body.appendChild(link); // Required for FF
    link.click();
    document.body.removeChild(link);
};
