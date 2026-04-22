require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const predictController = require('./controllers/predictController');
const catalogController = require('./controllers/catalogController');
const historyController = require('./controllers/historyController');
const authController = require('./controllers/authController');
const { auth } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tracuumanghe';

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(__dirname)); // Serve frontend files from root

// Routes
app.post('/api/auth/login', authController.login);
app.post('/api/auth/register', authController.register);
app.post('/api/predict', auth, predictController.predict);
app.post('/api/predict-batch', auth, predictController.predictBatch);

// Catalog management
app.get('/api/catalog', auth, catalogController.getCatalogs);
app.post('/api/catalog', auth, catalogController.saveCatalog);
app.delete('/api/catalog/:id', auth, catalogController.deleteCatalog);

// History management
app.get('/api/history', auth, historyController.getHistoryList);
app.post('/api/history', auth, historyController.saveHistory);
app.post('/api/history/bulk', auth, historyController.bulkSaveHistory);
app.patch('/api/history/:id/public', auth, historyController.togglePublic);

// User management (Admin only)
app.get('/api/users', auth, authController.getUsers);
app.put('/api/users/:id', auth, authController.updateUser);
app.delete('/api/users/:id', auth, authController.deleteUser);

// Health check
app.get('/health', (req, res) => res.json({ status: 'OK', database: mongoose.connection.readyState }));

// Database connection
mongoose.connect(MONGODB_URI)
    .then(() => console.log('✅ Connected to MongoDB'))
    .catch(err => console.error('❌ MongoDB connection error:', err));

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});
