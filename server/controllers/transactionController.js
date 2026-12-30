const Transaction = require("../models/Transaction");
const { memoryTransactions } = require("../utils/store");

exports.getTransactions = async (req, res) => {
    try {
        const transactions = await Transaction.find().sort({ createdAt: -1 });
        res.json({
            success: true,
            transactions: transactions.length ? transactions : memoryTransactions
        });
    } catch (err) {
        res.json({
            success: true,
            transactions: memoryTransactions
        });
    }
};

exports.saveTransaction = async (req, res) => {
    try {
        const transaction = await Transaction.create(req.body);
        memoryTransactions.unshift(transaction);
        res.json({
            success: true,
            transaction
        });
    } catch (err) {
        const newTx = { ...req.body, createdAt: new Date() };
        memoryTransactions.unshift(newTx);
        res.json({
            success: true,
            transaction: newTx
        });
    }
};