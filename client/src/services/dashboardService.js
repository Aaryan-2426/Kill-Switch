import axios from "axios";

const API = "/dashboard";

export const getDashboardStats = async () => {
    try {
        const res = await axios.get(API);
        if (res.data) {
            return res.data;
        }
    } catch (err) {
        console.warn("Backend unavailable — using fallback dashboard stats");
    }
    return {
        success: true,
        total: 5,
        allowed: 3,
        blocked: 2,
        dailySpending: [
            { day: "Mon", amount: 20 },
            { day: "Tue", amount: 35 },
            { day: "Wed", amount: 10 },
            { day: "Thu", amount: 45 },
            { day: "Fri", amount: 15 },
            { day: "Sat", amount: 60 },
            { day: "Sun", amount: 25 }
        ],
        threatTrend: [
            { time: "Morning", risk: 15 },
            { time: "Afternoon", risk: 25 },
            { time: "Evening", risk: 90 },
            { time: "Night", risk: 20 }
        ]
    };
};