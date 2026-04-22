const mongoose = require('mongoose');

const HistoryBackupSchema = new mongoose.Schema({
    originalId: { type: mongoose.Schema.Types.ObjectId, ref: 'History' },
    data: Object, // Snaphot of the original record
    modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: String,
    timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('HistoryBackup', HistoryBackupSchema);
