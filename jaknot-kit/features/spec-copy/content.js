/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
    'use strict';

    function findSpecificationSection() {
        const headings = document.querySelectorAll('h1,h2,h3,h4,h5,h6');

        for (const heading of headings) {
            if (!heading.textContent.trim().toLowerCase().includes('spesifikasi')) {
                continue;
            }

            let current = heading.parentElement;

            for (let i = 0; i < 6 && current; i++) {
                const table = current.querySelector('table');

                if (table) {
                    return {
                        title: heading,
                        table
                    };
                }

                current = current.parentElement;
            }
        }

        return null;
    }

    function getLines(element) {
        return element.innerText
            .split('\n')
            .map(value => value.trim())
            .filter(Boolean);
    }

    function addSpecification(result, label, value) {
        const lines = getLines(value);

        if (!label || !lines.length) return;

        if (label.toLowerCase() === 'lain-lain') {
            result.push(...lines);
            return;
        }

        if (lines.length === 1) {
            result.push(`${label}: ${lines[0]}`);
            return;
        }

        result.push(`${label}:`);
        lines.forEach(line => result.push(`- ${line}`));
    }

    function extractSpecification() {
        const section = findSpecificationSection();

        if (!section) {
            alert('Tabel spesifikasi tidak ditemukan');
            return;
        }

        const rows = section.table.querySelectorAll('tr');
        const result = [];

        rows.forEach(row => {
            const cells = row.querySelectorAll('td');

            if (cells.length < 2) return;

            const label = cells[0].innerText.trim();

            addSpecification(result, label, cells[1]);
        });

        const output = result.join('\n');

        navigator.clipboard.writeText(output)
            .then(() => {
                const button = document.getElementById('copy-spec-btn');

                if (!button) return;

                button.textContent = 'Tersalin';

                setTimeout(() => {
                    button.textContent = 'Salin';
                }, 2000);
            })
            .catch(err => {
                console.error(err);
                alert('Gagal menyalin spesifikasi');
            });

        console.log(output);
    }

    function createButton() {
        const existing = document.getElementById('copy-spec-btn');
        const section = findSpecificationSection();

        if (existing && !section) {
            existing.remove();
            return;
        }

        if (existing || !section) {
            return;
        }

        const button = document.createElement('button');
        button.id = 'copy-spec-btn';
        button.type = 'button';
        button.textContent = 'Salin';

        Object.assign(button.style, {
            display: 'block',
            width: 'fit-content',
            marginBottom: '15px',
            padding: '4px 10px',
            fontSize: '12px',
            fontFamily: 'Poppins, sans-serif',
            lineHeight: '1.4',
            cursor: 'pointer',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            background: '#ffffff',
            color: '#111827',
            verticalAlign: 'middle'
        });

        button.addEventListener('click', extractSpecification);

        section.title.insertAdjacentElement('afterend', button);
    }

    function syncButton() {
        createButton();
    }

    createButton();

    const observer = new MutationObserver(syncButton);

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    window.addEventListener('popstate', syncButton);

    const originalPushState = history.pushState;
    history.pushState = function () {
        originalPushState.apply(this, arguments);
        syncButton();
    };

    const originalReplaceState = history.replaceState;
    history.replaceState = function () {
        originalReplaceState.apply(this, arguments);
        syncButton();
    };
})();

})();
