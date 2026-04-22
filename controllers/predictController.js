const Catalog = require('../models/Catalog');
const History = require('../models/History');
const { normalizeVN, tokenize, bigramDice, STOP_WORDS } = require('../utils/nlp');

// P43 Boost Mapping (Ported from auto.js)
const P43_VSIC_BOOST_MAP = {
    'nlts': { boostPrefixes: ['01', '02', '03'], boostFactor: 3.0, penaltyPrefixes: ['85', '86', '84', '64', '65'], penaltyFactor: 0.1 },
    'canhan': { boostPrefixes: ['47', '49', '56', '96'], boostFactor: 1.8, penaltyPrefixes: ['84', '85', '86'], penaltyFactor: 0.3 },
    'sncl': { boostPrefixes: ['85', '86', '84', '90', '91', '92'], boostFactor: 2.5, penaltyPrefixes: ['01', '02', '47', '49'], penaltyFactor: 0.1 },
    'snncl': { boostPrefixes: ['85', '86', '87', '88', '90', '96'], boostFactor: 2.0, penaltyPrefixes: ['01', '02', '47'], penaltyFactor: 0.2 },
    'cqnn': { boostPrefixes: ['84'], boostFactor: 3.0, penaltyPrefixes: ['47', '49', '01', '02'], penaltyFactor: 0.05 },
    'ctxh': { boostPrefixes: ['94', '84'], boostFactor: 2.5, penaltyPrefixes: ['47', '49', '01'], penaltyFactor: 0.1 },
    'dntn': { boostPrefixes: [], boostFactor: 1.0, penaltyPrefixes: ['84'], penaltyFactor: 0.5 },
    'htx': { boostPrefixes: ['01', '02', '10', '13', '46', '49'], boostFactor: 1.5, penaltyPrefixes: ['84', '85', '86'], penaltyFactor: 0.3 },
    'cathi': { boostPrefixes: ['47', '56', '45', '49', '96', '10', '13'], boostFactor: 1.5, penaltyPrefixes: ['84', '85', '86'], penaltyFactor: 0.2 },
};

const getP16Groups = (p16val) => {
    const p16 = normalizeVN(p16val || '');
    if (!p16) return null;
    if (p16.includes('tien si') || p16.includes('thac si')) return { high: ['1', '2'], low: ['6', '7', '8', '9'] };
    if (p16.includes('dai hoc') || p16.includes('cao dang')) return { high: ['1', '2', '3'], low: ['8', '9'] };
    if (p16.includes('trung cap')) return { high: ['3', '4', '5'], low: [] };
    if (p16.includes('so cap') || p16.includes('lai xe') || p16.includes('gplx')) return { high: ['7', '8', '5'], low: ['1', '2'] };
    if (p16.includes('khong') || p16 === '' || p16 === 'chua tot nghiep') return { high: ['6', '7', '8', '9'], low: ['1', '2', '3'] };
    return null;
};

exports.predictBatch = async (req, res) => {
    try {
        const { rows, scopes = ['personal', 'province'] } = req.body;
        const province = req.user.province;
        const userId = req.user.id;
        const userRole = req.user.role;

        if (scopes.includes('global') && userRole !== 'admin') {
            return res.status(403).json({ success: false, message: 'Only Admins can access Global data pool' });
        }

        const results = [];
        // Sequential for now to preserve scoring logic, but could be parallelized with Promise.all
        // for better performance on large sets.
        for (const row of rows) {
            const { p16, p39, p40, p41, p42, p43, p49 } = row;
            const jobSuggestions = await predictJob(p16, p39, p40, p43, p49, province, userId, scopes);
            const industrySuggestions = await predictIndustry(p41, p42, p43, province, userId, scopes);
            results.push({
                nghe: jobSuggestions[0] || null, // Best match only for batch
                nganh: industrySuggestions[0] || null,
                allNghe: jobSuggestions.slice(0, 2), // Keep top 2 for the table
                allNganh: industrySuggestions.slice(0, 2)
            });
        }

        res.json({ success: true, data: results });
    } catch (error) {
        console.error('Batch Prediction Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.predict = async (req, res) => {
    try {
        const { p16, p39, p40, p41, p42, p43, p49, scopes = ['personal', 'province'] } = req.body;
        const province = req.user.province;
        const userId = req.user.id;
        const userRole = req.user.role;

        // Security check for global scope
        if (scopes.includes('global') && userRole !== 'admin') {
            return res.status(403).json({ success: false, message: 'Only Admins can access Global data pool' });
        }

        // 1. Prediction for JOB (Nghe)
        const jobSuggestions = await predictJob(p16, p39, p40, p43, p49, province, userId, scopes);

        // 2. Prediction for INDUSTRY (Nganh)
        const industrySuggestions = await predictIndustry(p41, p42, p43, province, userId, scopes);

        res.json({
            success: true,
            data: {
                nghe: jobSuggestions,
                nganh: industrySuggestions
            }
        });
    } catch (error) {
        console.error('Prediction Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

async function predictJob(p16, p39, p40, p43, p49, province, userId, scopes) {
    const query = `${p39} ${p40}`.trim();
    if (!query) return [];

    const historyQuery = { $text: { $search: query }, $or: [] };
    if (scopes.includes('personal')) historyQuery.$or.push({ createdBy: userId });
    if (scopes.includes('province')) historyQuery.$or.push({ province: province, isPublic: true });

    // Fallback if no specific scopes provided (shouldn't happen with defaults)
    if (historyQuery.$or.length === 0) delete historyQuery.$or;

    const historyMatches = await History.find(historyQuery).limit(50);

    const scores = {};
    historyMatches.forEach(h => {
        if (h.maNghe) {
            let weight = (h.createdBy && h.createdBy.toString() === userId) ? 2 : 1;
            scores[h.maNghe] = (scores[h.maNghe] || 0) + weight;
        }
    });

    let catalogQuery = { type: 'nghe' };
    if (scopes.includes('global')) {
        catalogQuery.province = { $in: [province, 'global'] };
    } else {
        catalogQuery.province = province;
    }

    const catalogs = await Catalog.find(catalogQuery);
    // ... rest of logic for catalog expansion

    const results = await Promise.all(Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(async ([code, score]) => {
            const cat = await Catalog.findOne({ type: 'nghe', code, province: { $in: [province, 'global'] } });
            return {
                code,
                name: cat ? cat.name : 'Unknown',
                score: Math.min(95, score * 10)
            };
        }));

    return results;
}

async function predictIndustry(p41, p42, p43, province, userId, scopes) {
    const query = p42.trim();
    if (!query) return [];

    const historyQuery = { $text: { $search: query }, $or: [] };
    if (scopes.includes('personal')) historyQuery.$or.push({ createdBy: userId });
    if (scopes.includes('province')) historyQuery.$or.push({ province: province, isPublic: true });
    if (historyQuery.$or.length === 0) delete historyQuery.$or;

    const historyMatches = await History.find(historyQuery).limit(50);

    const scores = {};
    historyMatches.forEach(h => {
        if (h.maNganh) {
            let weight = (h.createdBy && h.createdBy.toString() === userId) ? 2 : 1;
            scores[h.maNganh] = (scores[h.maNganh] || 0) + weight;
        }
    });

    const results = await Promise.all(Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(async ([code, score]) => {
            const cat = await Catalog.findOne({ type: 'nganh', code, province: { $in: [province, 'global'] } });
            return {
                code,
                name: cat ? cat.name : 'Unknown',
                score: Math.min(95, score * 10)
            };
        }));

    return results;
}
