const mongoose = require('mongoose');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const Catalog = require('../models/Catalog');
const History = require('../models/History');
const { normalizeVN } = require('../utils/nlp');

require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tracuumanghe';

async function importCatalogs() {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('Connected to MongoDB for import');

        // 1. Import Nghe (Job Codes)
        console.log('Importing Job Codes...');
        const ngheFile = path.join(__dirname, '../data-manghe.xlsx');
        if (fs.existsSync(ngheFile)) {
            const wb = XLSX.readFile(ngheFile);
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });

            const docs = [];
            rows.slice(1).forEach(row => {
                const code = row[3] ? String(row[3]).trim() : '';
                const name = row[5] ? String(row[5]).trim() : '';
                if (code && name && /^\d{4}$/.test(code)) {
                    docs.push({
                        type: 'nghe',
                        code,
                        name,
                        norm: normalizeVN(name),
                        province: 'global'
                    });
                }
            });

            await Catalog.deleteMany({ type: 'nghe' });
            await Catalog.insertMany(docs);
            console.log(`✅ Imported ${docs.length} job codes`);
        }

        // 2. Import Nganh (Industry Codes)
        console.log('Importing Industry Codes...');
        const nganhFile = path.join(__dirname, '../data-manganh.xlsx');
        if (fs.existsSync(nganhFile)) {
            const wb = XLSX.readFile(nganhFile);
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });

            const docs = [];
            rows.slice(1).forEach(row => {
                let codeRaw = row[3] ? String(row[3]).trim() : '';
                const name = row[5] ? String(row[5]).trim() : '';
                if (codeRaw && name) {
                    const code = (codeRaw.length === 3 && !isNaN(codeRaw)) ? codeRaw.padStart(4, '0') : codeRaw;
                    if (/^\d{4}$/.test(code)) {
                        docs.push({
                            type: 'nganh',
                            code,
                            name,
                            norm: normalizeVN(name),
                            province: 'global'
                        });
                    }
                }
            });
            await Catalog.deleteMany({ type: 'nganh' });
            await Catalog.insertMany(docs);
            console.log(`✅ Imported ${docs.length} industry codes`);
        }

        process.exit(0);
    } catch (error) {
        console.error('Import Error:', error);
        process.exit(1);
    }
}

importCatalogs();
