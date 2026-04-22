const mongoose = require('mongoose');

const HistorySchema = new mongoose.Schema({
    p16: String,
    p39: String,
    p40: String,
    p41: String,
    p42: String,
    p43: String,
    p49: String,
    maNghe: String,
    maNganh: String,
    province: { type: String, required: true }, // Tenant ID
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isPublic: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now }
});

// For Inverted Index-like search in MongoDB
HistorySchema.index({ p39: 'text', p40: 'text', p42: 'text' });
HistorySchema.index({ province: 1 });

module.exports = mongoose.model('History', HistorySchema);
