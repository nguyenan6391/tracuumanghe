const History = require('../models/History');
const HistoryBackup = require('../models/HistoryBackup');

exports.saveHistory = async (req, res) => {
    try {
        const { p39, p40, p42, maNghe, maNganh, isPublic = false } = req.body;
        const province = req.user.province;
        const userId = req.user.id;

        // Find existing record to potentially backup
        let existing = await History.findOne({ p39, p40, p42, province });

        if (existing) {
            // Backup before update
            const backup = new HistoryBackup({
                originalId: existing._id,
                data: existing.toObject(),
                modifiedBy: userId,
                reason: 'Update via Auto UI'
            });
            await backup.save();

            // Update existing
            existing.maNghe = maNghe;
            existing.maNganh = maNganh;
            existing.createdBy = userId;
            existing.isPublic = isPublic;
            await existing.save();
            return res.json({ success: true, message: 'Updated with backup', data: existing });
        }

        const newHistory = new History({
            ...req.body,
            province,
            createdBy: userId,
            isPublic
        });
        await newHistory.save();
        res.json({ success: true, data: newHistory });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getHistoryList = async (req, res) => {
    try {
        const { province, isPublic, createdBy } = req.query;
        let query = {};

        // Security filtering
        if (req.user.role !== 'admin') {
            // Non-admins can see their own or public records of their province
            query.$or = [
                { createdBy: req.user.id },
                { province: req.user.province, isPublic: true }
            ];
        } else {
            // Admins can see anything, but can filter
            if (province) query.province = province;
            if (isPublic) query.isPublic = isPublic === 'true';
            if (createdBy) query.createdBy = createdBy;
        }

        const list = await History.find(query).sort({ timestamp: -1 }).limit(100);
        res.json({ success: true, data: list });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.togglePublic = async (req, res) => {
    try {
        // Only admin or the owner (if allowed policy) can toggle
        const record = await History.findById(req.params.id);
        if (!record) return res.status(404).json({ success: false, message: 'Record not found' });

        if (req.user.role !== 'admin' && record.createdBy.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'No permission' });
        }

        record.isPublic = !record.isPublic;
        await record.save();
        res.json({ success: true, isPublic: record.isPublic });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.bulkSaveHistory = async (req, res) => {
    try {
        const { rows } = req.body;
        const province = req.user.province;
        const userId = req.user.id;

        const operations = rows.map(row => ({
            updateOne: {
                filter: { p39: row.p39, p40: row.p40, p42: row.p42, province },
                update: {
                    $set: {
                        ...row,
                        province,
                        createdBy: userId,
                        timestamp: new Date()
                    }
                },
                upsert: true
            }
        }));

        const result = await History.bulkWrite(operations);
        res.json({ success: true, message: `Successfully processed ${rows.length} records`, data: result });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
