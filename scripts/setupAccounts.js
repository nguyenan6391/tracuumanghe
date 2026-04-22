const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tracuumanghe';

async function setupAccounts() {
    try {
        await mongoose.connect(MONGODB_URI);

        // Create Admin
        if (!(await User.findOne({ username: 'admin' }))) {
            const admin = new User({
                username: 'admin',
                password: 'adminpassword123',
                province: 'global',
                role: 'admin'
            });
            await admin.save();
            console.log('✅ Admin account created');
        }

        // Create Province User (Example: 67 - Bà Rịa - Vũng Tàu)
        if (!(await User.findOne({ username: 'vungtau_user' }))) {
            const vtUser = new User({
                username: 'vungtau_user',
                password: 'vtpassword123',
                province: '67',
                role: 'user'
            });
            await vtUser.save();
            console.log('✅ Province account (67) created');
        }

        process.exit(0);
    } catch (error) {
        console.error('Setup error:', error);
        process.exit(1);
    }
}

setupAccounts();
