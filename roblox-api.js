// Roblox API interaction functions
class RobloxAPI {
    constructor() {
        this.requestQueue = [];
        this.isProcessingQueue = false;
        this.lastRequestTime = 0;
    }

    // Rate limiting wrapper for API requests
    async makeRequest(url, options = {}) {
        return new Promise((resolve, reject) => {
            this.requestQueue.push({ url, options, resolve, reject });
            this.processQueue();
        });
    }

    async processQueue() {
        if (this.isProcessingQueue || this.requestQueue.length === 0) {
            return;
        }

        this.isProcessingQueue = true;

        while (this.requestQueue.length > 0) {
            const { url, options, resolve, reject } = this.requestQueue.shift();
            
            // Rate limiting delay
            const now = Date.now();
            const timeSinceLastRequest = now - this.lastRequestTime;
            const delay = Math.max(0, CONFIG.RATE_LIMIT.DELAY_BETWEEN_REQUESTS - timeSinceLastRequest);
            
            if (delay > 0) {
                await this.sleep(delay);
            }

            try {
                const response = await this.fetchWithRetry(url, options);
                this.lastRequestTime = Date.now();
                resolve(response);
            } catch (error) {
                reject(error);
            }
        }

        this.isProcessingQueue = false;
    }

    async fetchWithRetry(url, options = {}, retries = CONFIG.RATE_LIMIT.MAX_RETRIES) {
        try {
            const response = await fetch(url, {
                ...options,
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            if (retries > 0) {
                await this.sleep(CONFIG.RATE_LIMIT.RETRY_DELAY);
                return this.fetchWithRetry(url, options, retries - 1);
            }
            throw error;
        }
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Get user information by ID
    async getUserInfo(userId) {
        const url = `${CONFIG.ROBLOX_API.USERS_API}/v1/users/${userId}`;
        try {
            return await this.makeRequest(url);
        } catch (error) {
            console.error(`Failed to get user info for ${userId}:`, error);
            throw new Error(`Failed to get user information: ${error.message}`);
        }
    }

    // Get user badges with pagination
    async getUserBadges(userId) {
        const allBadges = [];
        let cursor = '';
        let totalBadges = 0;

        try {
            do {
                const url = `${CONFIG.ROBLOX_API.BADGES_API}/v1/users/${userId}/badges?limit=${CONFIG.PAGINATION.BADGES_PER_PAGE}&sortOrder=Asc${cursor ? `&cursor=${cursor}` : ''}`;
                const response = await this.makeRequest(url);
                
                if (response.data) {
                    allBadges.push(...response.data);
                    totalBadges = response.data.length;
                }
                
                cursor = response.nextPageCursor || '';
                
                // Safety break to prevent infinite loops
                if (allBadges.length >= 1000) break;
                
            } while (cursor);

            return {
                badges: allBadges,
                totalCount: allBadges.length
            };
        } catch (error) {
            console.error(`Failed to get user badges for ${userId}:`, error);
            return { badges: [], totalCount: 0 };
        }
    }

    // Check if user inventory is accessible
    async checkInventoryAccess(userId) {
        const url = `${CONFIG.ROBLOX_API.INVENTORY_API}/v1/users/${userId}/assets/collectibles?sortOrder=Asc&limit=1`;
        try {
            await this.makeRequest(url);
            return true; // If no error, inventory is accessible
        } catch (error) {
            if (error.message.includes('401') || error.message.includes('403')) {
                return false; // Inventory is private
            }
            throw error; // Re-throw other errors
        }
    }

    // Get group members with pagination
    async getGroupMembers(groupId) {
        const allMembers = [];
        let cursor = '';
        let memberCount = 0;

        try {
            do {
                const url = `${CONFIG.ROBLOX_API.GROUPS_API}/v1/groups/${groupId}/users?sortOrder=Asc&limit=${CONFIG.PAGINATION.MEMBERS_PER_PAGE}${cursor ? `&cursor=${cursor}` : ''}`;
                const response = await this.makeRequest(url);
                
                if (response.data) {
                    // Extract just the user IDs and basic info
                    const members = response.data.map(member => ({
                        userId: member.user.userId,
                        username: member.user.username,
                        displayName: member.user.displayName,
                        role: member.role.name,
                        joinDate: member.user.created || null
                    }));
                    
                    allMembers.push(...members);
                    memberCount += members.length;
                }
                
                cursor = response.nextPageCursor || '';
                
                // Safety break to prevent excessive API calls
                if (allMembers.length >= CONFIG.PAGINATION.MAX_MEMBERS_PER_GROUP) break;
                
            } while (cursor && memberCount > 0);

            return allMembers;
        } catch (error) {
            console.error(`Failed to get members for group ${groupId}:`, error);
            throw new Error(`Failed to get group members: ${error.message}`);
        }
    }

    // Get group information
    async getGroupInfo(groupId) {
        const url = `${CONFIG.ROBLOX_API.GROUPS_API}/v1/groups/${groupId}`;
        try {
            return await this.makeRequest(url);
        } catch (error) {
            console.error(`Failed to get group info for ${groupId}:`, error);
            return null;
        }
    }

    // Get user's friends
    async getUserFriends(userId) {
        const allFriends = [];
        let cursor = '';

        try {
            do {
                const url = `${CONFIG.ROBLOX_API.FRIENDS_API}/v1/users/${userId}/friends?limit=${CONFIG.PAGINATION.FRIENDS_PER_PAGE}${cursor ? `&cursor=${cursor}` : ''}`;
                const response = await this.makeRequest(url);
                
                if (response.data) {
                    const friends = response.data.map(friend => ({
                        userId: friend.id,
                        username: friend.name,
                        displayName: friend.displayName
                    }));
                    allFriends.push(...friends);
                }
                
                cursor = response.nextPageCursor || '';
                
                // Safety break
                if (allFriends.length >= 1000) break;
                
            } while (cursor);

            return allFriends;
        } catch (error) {
            console.error(`Failed to get friends for user ${userId}:`, error);
            return [];
        }
    }

    // Get users that the user is following
    async getUserFollowings(userId) {
        const allFollowings = [];
        let cursor = '';

        try {
            do {
                const url = `${CONFIG.ROBLOX_API.FOLLOWINGS_API}/v1/users/${userId}/followings?limit=${CONFIG.PAGINATION.FOLLOWINGS_PER_PAGE}${cursor ? `&cursor=${cursor}` : ''}`;
                const response = await this.makeRequest(url);
                
                if (response.data) {
                    const followings = response.data.map(following => ({
                        userId: following.id,
                        username: following.name,
                        displayName: following.displayName
                    }));
                    allFollowings.push(...followings);
                }
                
                cursor = response.nextPageCursor || '';
                
                // Safety break
                if (allFollowings.length >= 1000) break;
                
            } while (cursor);

            return allFollowings;
        } catch (error) {
            console.error(`Failed to get followings for user ${userId}:`, error);
            return [];
        }
    }

    // Calculate account age in days
    calculateAccountAge(createdDate) {
        if (!createdDate) return 0;
        
        const created = new Date(createdDate);
        const now = new Date();
        const diffTime = Math.abs(now - created);
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        
        return diffDays;
    }

    // Utility function to check if a user is in a list of members
    isUserInMembersList(userId, membersList) {
        return membersList.some(member => member.userId === parseInt(userId));
    }

    // Get multiple group members in parallel with proper error handling
    async scrapeMultipleGroups(groupIds, progressCallback) {
        const results = {};
        const totalGroups = groupIds.length;
        let processedGroups = 0;

        for (const groupId of groupIds) {
            try {
                if (progressCallback) {
                    progressCallback(processedGroups, totalGroups, `Scraping group ${groupId}...`);
                }

                const [groupInfo, members] = await Promise.all([
                    this.getGroupInfo(groupId),
                    this.getGroupMembers(groupId)
                ]);

                results[groupId] = {
                    groupInfo,
                    members,
                    memberCount: members.length,
                    scrapedAt: new Date().toISOString()
                };

                processedGroups++;
                
                if (progressCallback) {
                    progressCallback(processedGroups, totalGroups, `Scraped ${members.length} members from group ${groupId}`);
                }

            } catch (error) {
                console.error(`Failed to scrape group ${groupId}:`, error);
                results[groupId] = {
                    error: error.message,
                    members: [],
                    memberCount: 0,
                    scrapedAt: new Date().toISOString()
                };
                processedGroups++;
            }

            // Small delay between groups to be nice to the API
            if (processedGroups < totalGroups) {
                await this.sleep(500);
            }
        }

        return results;
    }
}

// Create a global instance
const robloxAPI = new RobloxAPI();