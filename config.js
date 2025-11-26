// Configuration settings for the Roblox Background Check System
const CONFIG = {
    // Default blacklisted group IDs (can be overridden by user)
    DEFAULT_BLACKLISTED_GROUPS: [
        // Add default group IDs here if needed
    ],
    
    // Default minimum account age in days
    DEFAULT_MIN_ACCOUNT_AGE: 30,
    
    // Minimum badges equivalent to 10 pages (Roblox shows ~50 badges per page)
    MIN_BADGES_REQUIRED: 500,
    
    // API endpoints
    ROBLOX_API: {
        BASE_URL: 'https://api.roblox.com',
        USERS_API: 'https://users.roblox.com',
        GROUPS_API: 'https://groups.roblox.com',
        INVENTORY_API: 'https://inventory.roblox.com',
        FRIENDS_API: 'https://friends.roblox.com',
        FOLLOWINGS_API: 'https://friends.roblox.com',
        BADGES_API: 'https://badges.roblox.com'
    },
    
    // Rate limiting settings
    RATE_LIMIT: {
        REQUESTS_PER_SECOND: 10,
        DELAY_BETWEEN_REQUESTS: 100, // milliseconds
        MAX_RETRIES: 3,
        RETRY_DELAY: 1000 // milliseconds
    },
    
    // Pagination settings
    PAGINATION: {
        MAX_MEMBERS_PER_GROUP: 10000, // Limit to prevent excessive API calls
        MEMBERS_PER_PAGE: 100,
        BADGES_PER_PAGE: 100,
        FRIENDS_PER_PAGE: 100,
        FOLLOWINGS_PER_PAGE: 100
    },
    
    // Check settings
    CHECKS: {
        ENABLE_GROUP_CHECK: true,
        ENABLE_BADGE_CHECK: true,
        ENABLE_INVENTORY_CHECK: true,
        ENABLE_ACCOUNT_AGE_CHECK: true,
        ENABLE_CONNECTIONS_CHECK: true,
        ENABLE_FOLLOWINGS_CHECK: true
    },
    
    // UI settings
    UI: {
        SHOW_DETAILED_RESULTS: true,
        AUTO_SCROLL_TO_RESULTS: true,
        SHOW_PROGRESS_BARS: true
    }
};

// Export configuration for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
}