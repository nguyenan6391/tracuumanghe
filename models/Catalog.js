const mongoose = require('mongoose');

const CatalogSchema = new mongoose.Schema({
    type: { type: String, enum: ['nghe', 'nganh'], required: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    norm: { type: String }, // Normalized name for search
    province: { type: String, default: 'global' } // For multi-tenant
});

CatalogSchema.index({ type: 1, code: 1 }, { unique: true });
CatalogSchema.index({ type: 1, norm: 'text' });

module.exports = mongoose.model('Catalog', CatalogSchema);
