const Catalog = require('../models/Catalog');
const { normalizeVN } = require('../utils/nlp');

exports.getCatalogs = async (req, res) => {
    try {
        const { type } = req.query;
        const query = { province: { $in: [req.user.province, 'global'] } };
        if (type) query.type = type;

        const catalogs = await Catalog.find(query).sort({ code: 1 });
        res.json({ success: true, data: catalogs });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.saveCatalog = async (req, res) => {
    try {
        const { type, code, name } = req.body;
        const province = req.user.province;

        let item = await Catalog.findOne({ type, code, province });
        if (item) {
            item.name = name;
            item.norm = normalizeVN(name);
        } else {
            item = new Catalog({
                type,
                code,
                name,
                norm: normalizeVN(name),
                province
            });
        }
        await item.save();
        res.json({ success: true, data: item });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteCatalog = async (req, res) => {
    try {
        const { id } = req.params;
        await Catalog.findOneAndDelete({ _id: id, province: req.user.province });
        res.json({ success: true, message: 'Deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
