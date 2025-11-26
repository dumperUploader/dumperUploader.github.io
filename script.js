// Main application logic for Roblox Background Check System
class BackgroundCheckApp {
    constructor() {
        this.scrapedData = {};
        this.initializeEventListeners();
        this.loadConfiguration();
    }

    initializeEventListeners() {
        // Scrape groups button
        document.getElementById('scrape-groups-btn').addEventListener('click', () => {
            this.scrapeGroups();
        });

        // Check user button
        document.getElementById('check-user-btn').addEventListener('click', () => {
            this.checkUser();
        });

        // Load saved configuration on page load
        this.loadSavedSettings();
    }

    loadConfiguration() {
        // Load default values into form fields
        document.getElementById('min-account-age').value = CONFIG.DEFAULT_MIN_ACCOUNT_AGE;
        
        if (CONFIG.DEFAULT_BLACKLISTED_GROUPS.length > 0) {
            document.getElementById('blacklisted-groups').value = CONFIG.DEFAULT_BLACKLISTED_GROUPS.join(', ');
        }
    }

    loadSavedSettings() {
        // Load from localStorage if available
        const savedGroups = localStorage.getItem('blacklistedGroups');
        const savedMinAge = localStorage.getItem('minAccountAge');
        const savedData = localStorage.getItem('scrapedData');

        if (savedGroups) {
            document.getElementById('blacklisted-groups').value = savedGroups;
        }

        if (savedMinAge) {
            document.getElementById('min-account-age').value = savedMinAge;
        }

        if (savedData) {
            try {
                this.scrapedData = JSON.parse(savedData);
                this.updateDatabaseInfo();
            } catch (error) {
                console.error('Failed to load saved data:', error);
            }
        }
    }

    saveSettings() {
        // Save to localStorage
        const groups = document.getElementById('blacklisted-groups').value;
        const minAge = document.getElementById('min-account-age').value;

        localStorage.setItem('blacklistedGroups', groups);
        localStorage.setItem('minAccountAge', minAge);
        localStorage.setItem('scrapedData', JSON.stringify(this.scrapedData));
    }

    getBlacklistedGroups() {
        const input = document.getElementById('blacklisted-groups').value.trim();
        if (!input) return [];
        
        return input.split(',')
            .map(id => id.trim())
            .filter(id => id && !isNaN(id))
            .map(id => parseInt(id));
    }

    getMinAccountAge() {
        const age = parseInt(document.getElementById('min-account-age').value);
        return isNaN(age) ? CONFIG.DEFAULT_MIN_ACCOUNT_AGE : age;
    }

    async scrapeGroups() {
        const groupIds = this.getBlacklistedGroups();
        
        if (groupIds.length === 0) {
            this.showError('Please enter at least one group ID to scrape.');
            return;
        }

        const button = document.getElementById('scrape-groups-btn');
        const progressBar = document.getElementById('scrape-progress');
        const progressFill = progressBar.querySelector('.progress-fill');
        const progressText = progressBar.querySelector('.progress-text');

        // Disable button and show progress
        button.disabled = true;
        progressBar.style.display = 'block';
        
        try {
            this.scrapedData = await robloxAPI.scrapeMultipleGroups(groupIds, (processed, total, status) => {
                const percentage = (processed / total) * 100;
                progressFill.style.width = `${percentage}%`;
                progressText.textContent = status;
            });

            progressText.textContent = 'Scraping completed!';
            this.updateDatabaseInfo();
            this.saveSettings();
            
            setTimeout(() => {
                progressBar.style.display = 'none';
            }, 2000);

        } catch (error) {
            console.error('Scraping failed:', error);
            this.showError(`Failed to scrape groups: ${error.message}`);
        } finally {
            button.disabled = false;
        }
    }

    updateDatabaseInfo() {
        const databaseInfo = document.getElementById('database-info');
        
        if (Object.keys(this.scrapedData).length === 0) {
            databaseInfo.innerHTML = '<p>No groups scraped yet. Configure blacklisted groups above and click "Scrape Group Members".</p>';
            return;
        }

        let totalMembers = 0;
        let groupsInfo = [];

        for (const [groupId, data] of Object.entries(this.scrapedData)) {
            totalMembers += data.memberCount || 0;
            groupsInfo.push({
                id: groupId,
                name: data.groupInfo?.name || 'Unknown Group',
                memberCount: data.memberCount || 0,
                scrapedAt: data.scrapedAt,
                hasError: !!data.error
            });
        }

        const groupStats = groupsInfo.map(group => `
            <div class="stat-card">
                <span class="stat-number">${group.memberCount}</span>
                <span class="stat-label">${group.name}${group.hasError ? ' (Error)' : ''}</span>
            </div>
        `).join('');

        databaseInfo.innerHTML = `
            <div class="database-info">
                <h4>Database Summary</h4>
                <p>Total Groups: ${groupsInfo.length} | Total Members: ${totalMembers}</p>
                <p>Last Updated: ${new Date().toLocaleString()}</p>
            </div>
            <div class="group-stats">
                ${groupStats}
            </div>
        `;
    }

    async checkUser() {
        const userId = document.getElementById('user-id').value.trim();
        
        if (!userId || isNaN(userId)) {
            this.showError('Please enter a valid Roblox user ID.');
            return;
        }

        if (Object.keys(this.scrapedData).length === 0) {
            this.showError('Please scrape group members first before running background checks.');
            return;
        }

        const button = document.getElementById('check-user-btn');
        const progressBar = document.getElementById('check-progress');
        const resultsSection = document.getElementById('results-section');

        // Show loading state
        button.disabled = true;
        progressBar.style.display = 'block';
        progressBar.querySelector('.progress-text').textContent = 'Running background check...';

        try {
            const results = await this.performBackgroundCheck(parseInt(userId));
            this.displayResults(results);
            
            // Show results section and scroll to it
            resultsSection.style.display = 'block';
            if (CONFIG.UI.AUTO_SCROLL_TO_RESULTS) {
                resultsSection.scrollIntoView({ behavior: 'smooth' });
            }

        } catch (error) {
            console.error('Background check failed:', error);
            this.showError(`Background check failed: ${error.message}`);
        } finally {
            button.disabled = false;
            progressBar.style.display = 'none';
        }
    }

    async performBackgroundCheck(userId) {
        const results = {
            userId,
            timestamp: new Date().toISOString(),
            userInfo: null,
            checks: {
                groupMembership: { status: 'unknown', details: null },
                badges: { status: 'unknown', details: null },
                inventory: { status: 'unknown', details: null },
                accountAge: { status: 'unknown', details: null },
                connections: { status: 'unknown', details: null }
            },
            affiliatedMembers: [],
            overallResult: 'unknown'
        };

        try {
            // Get user information
            results.userInfo = await robloxAPI.getUserInfo(userId);
            
            // Check 1: Group membership
            if (CONFIG.CHECKS.ENABLE_GROUP_CHECK) {
                results.checks.groupMembership = await this.checkGroupMembership(userId);
            }

            // Check 2: Badge count
            if (CONFIG.CHECKS.ENABLE_BADGE_CHECK) {
                results.checks.badges = await this.checkBadges(userId);
            }

            // Check 3: Inventory access
            if (CONFIG.CHECKS.ENABLE_INVENTORY_CHECK) {
                results.checks.inventory = await this.checkInventory(userId);
            }

            // Check 4: Account age
            if (CONFIG.CHECKS.ENABLE_ACCOUNT_AGE_CHECK) {
                results.checks.accountAge = await this.checkAccountAge(results.userInfo);
            }

            // Check 5: Connections (friends and followings)
            if (CONFIG.CHECKS.ENABLE_CONNECTIONS_CHECK) {
                results.checks.connections = await this.checkConnections(userId);
            }

            // Determine overall result
            results.overallResult = this.calculateOverallResult(results.checks);
            
            // Collect all affiliated members
            results.affiliatedMembers = this.collectAffiliatedMembers(results.checks);

        } catch (error) {
            console.error('Error during background check:', error);
            throw error;
        }

        return results;
    }

    async checkGroupMembership(userId) {
        const affiliatedGroups = [];
        
        for (const [groupId, data] of Object.entries(this.scrapedData)) {
            if (data.members && robloxAPI.isUserInMembersList(userId, data.members)) {
                affiliatedGroups.push({
                    groupId,
                    groupName: data.groupInfo?.name || 'Unknown Group',
                    memberInfo: data.members.find(m => m.userId === userId)
                });
            }
        }

        return {
            status: affiliatedGroups.length > 0 ? 'fail' : 'pass',
            details: {
                affiliatedGroups,
                totalGroupsChecked: Object.keys(this.scrapedData).length
            }
        };
    }

    async checkBadges(userId) {
        try {
            const badgeData = await robloxAPI.getUserBadges(userId);
            const hasEnoughBadges = badgeData.totalCount >= CONFIG.MIN_BADGES_REQUIRED;
            
            return {
                status: hasEnoughBadges ? 'pass' : 'fail',
                details: {
                    badgeCount: badgeData.totalCount,
                    required: CONFIG.MIN_BADGES_REQUIRED,
                    equivalentPages: Math.floor(badgeData.totalCount / 50) // Assuming 50 badges per page
                }
            };
        } catch (error) {
            return {
                status: 'warning',
                details: {
                    error: error.message,
                    badgeCount: 0
                }
            };
        }
    }

    async checkInventory(userId) {
        try {
            const isAccessible = await robloxAPI.checkInventoryAccess(userId);
            
            return {
                status: isAccessible ? 'pass' : 'fail',
                details: {
                    isAccessible,
                    message: isAccessible ? 'Inventory is public' : 'Inventory is private or restricted'
                }
            };
        } catch (error) {
            return {
                status: 'warning',
                details: {
                    error: error.message,
                    isAccessible: false
                }
            };
        }
    }

    async checkAccountAge(userInfo) {
        if (!userInfo || !userInfo.created) {
            return {
                status: 'warning',
                details: {
                    error: 'Unable to determine account creation date',
                    accountAge: 0
                }
            };
        }

        const accountAge = robloxAPI.calculateAccountAge(userInfo.created);
        const minAge = this.getMinAccountAge();
        const isOldEnough = accountAge >= minAge;

        return {
            status: isOldEnough ? 'pass' : 'fail',
            details: {
                accountAge,
                required: minAge,
                createdDate: userInfo.created,
                isOldEnough
            }
        };
    }

    async checkConnections(userId) {
        try {
            const [friends, followings] = await Promise.all([
                robloxAPI.getUserFriends(userId),
                robloxAPI.getUserFollowings(userId)
            ]);

            const affiliatedConnections = [];

            // Check friends
            for (const friend of friends) {
                for (const [groupId, data] of Object.entries(this.scrapedData)) {
                    if (data.members && robloxAPI.isUserInMembersList(friend.userId, data.members)) {
                        affiliatedConnections.push({
                            userId: friend.userId,
                            username: friend.username,
                            displayName: friend.displayName,
                            connectionType: 'friend',
                            groupId,
                            groupName: data.groupInfo?.name || 'Unknown Group'
                        });
                    }
                }
            }

            // Check followings
            for (const following of followings) {
                for (const [groupId, data] of Object.entries(this.scrapedData)) {
                    if (data.members && robloxAPI.isUserInMembersList(following.userId, data.members)) {
                        // Avoid duplicates if someone is both friend and following
                        const exists = affiliatedConnections.some(conn => 
                            conn.userId === following.userId && conn.groupId === groupId
                        );
                        
                        if (!exists) {
                            affiliatedConnections.push({
                                userId: following.userId,
                                username: following.username,
                                displayName: following.displayName,
                                connectionType: 'following',
                                groupId,
                                groupName: data.groupInfo?.name || 'Unknown Group'
                            });
                        } else {
                            // Update existing entry to show both connection types
                            const existing = affiliatedConnections.find(conn => 
                                conn.userId === following.userId && conn.groupId === groupId
                            );
                            if (existing) {
                                existing.connectionType = 'friend & following';
                            }
                        }
                    }
                }
            }

            return {
                status: affiliatedConnections.length > 0 ? 'fail' : 'pass',
                details: {
                    affiliatedConnections,
                    totalFriends: friends.length,
                    totalFollowings: followings.length
                }
            };

        } catch (error) {
            return {
                status: 'warning',
                details: {
                    error: error.message,
                    affiliatedConnections: []
                }
            };
        }
    }

    calculateOverallResult(checks) {
        let hasFailures = false;
        let hasWarnings = false;

        for (const check of Object.values(checks)) {
            if (check.status === 'fail') {
                hasFailures = true;
            } else if (check.status === 'warning') {
                hasWarnings = true;
            }
        }

        if (hasFailures) return 'fail';
        if (hasWarnings) return 'warning';
        return 'pass';
    }

    collectAffiliatedMembers(checks) {
        const affiliated = [];

        // From group membership check
        if (checks.groupMembership?.details?.affiliatedGroups) {
            for (const group of checks.groupMembership.details.affiliatedGroups) {
                affiliated.push({
                    userId: group.memberInfo?.userId,
                    username: group.memberInfo?.username,
                    displayName: group.memberInfo?.displayName,
                    source: 'direct_member',
                    groupId: group.groupId,
                    groupName: group.groupName
                });
            }
        }

        // From connections check
        if (checks.connections?.details?.affiliatedConnections) {
            affiliated.push(...checks.connections.details.affiliatedConnections.map(conn => ({
                ...conn,
                source: conn.connectionType
            })));
        }

        return affiliated;
    }

    displayResults(results) {
        const resultsContent = document.getElementById('results-content');
        
        // Generate user summary
        const userSummary = this.generateUserSummary(results);
        
        // Generate check results
        const checkResults = this.generateCheckResults(results.checks);
        
        // Generate affiliated members list
        const affiliatedMembersList = this.generateAffiliatedMembersList(results.affiliatedMembers);
        
        // Generate overall result summary
        const overallSummary = this.generateOverallSummary(results);

        resultsContent.innerHTML = `
            ${userSummary}
            ${overallSummary}
            ${checkResults}
            ${affiliatedMembersList}
        `;
    }

    generateUserSummary(results) {
        if (!results.userInfo) {
            return '<div class="error-message">Unable to retrieve user information</div>';
        }

        const user = results.userInfo;
        const avatarUrl = `https://www.roblox.com/headshot-thumbnail/image?userId=${user.id}&width=150&height=150&format=png`;

        return `
            <div class="user-summary">
                <div class="user-header">
                    <img src="${avatarUrl}" alt="User Avatar" class="user-avatar" onerror="this.src='data:image/svg+xml,<svg xmlns=\\"http://www.w3.org/2000/svg\\" width=\\"60\\" height=\\"60\\"><rect width=\\"60\\" height=\\"60\\" fill=\\"%23e2e8f0\\"/><text x=\\"50%\\" y=\\"50%\\" text-anchor=\\"middle\\" dy=\\".35em\\" fill=\\"%234a5568\\">?</text></svg>'">
                    <div class="user-info">
                        <h3>${user.displayName || user.name}</h3>
                        <p>@${user.name} (ID: ${user.id})</p>
                        <p>Created: ${new Date(user.created).toLocaleDateString()}</p>
                    </div>
                </div>
            </div>
        `;
    }

    generateOverallSummary(results) {
        const statusClass = results.overallResult;
        const statusText = results.overallResult === 'pass' ? 'PASSED' : 
                          results.overallResult === 'fail' ? 'FAILED' : 'WARNING';
        const statusColor = results.overallResult === 'pass' ? '#48bb78' : 
                           results.overallResult === 'fail' ? '#f56565' : '#ed8936';

        return `
            <div class="check-result ${statusClass}">
                <div class="result-header">
                    <span class="result-title">Overall Background Check Result</span>
                    <span class="result-status status-${statusClass}">${statusText}</span>
                </div>
                <div class="result-details">
                    <p style="color: ${statusColor}; font-weight: 600;">
                        ${results.overallResult === 'pass' ? '✅ User passed all background checks' :
                          results.overallResult === 'fail' ? '❌ User failed one or more critical checks' :
                          '⚠️ Some checks could not be completed'}
                    </p>
                    <p>Check completed on: ${new Date(results.timestamp).toLocaleString()}</p>
                </div>
            </div>
        `;
    }

    generateCheckResults(checks) {
        return Object.entries(checks).map(([checkName, result]) => {
            const title = this.getCheckTitle(checkName);
            const details = this.getCheckDetails(checkName, result);
            
            return `
                <div class="check-result ${result.status}">
                    <div class="result-header">
                        <span class="result-title">${title}</span>
                        <span class="result-status status-${result.status}">${result.status.toUpperCase()}</span>
                    </div>
                    <div class="result-details">${details}</div>
                </div>
            `;
        }).join('');
    }

    getCheckTitle(checkName) {
        const titles = {
            groupMembership: 'Blacklisted Group Membership',
            badges: 'Badge Count Verification',
            inventory: 'Inventory Accessibility',
            accountAge: 'Account Age Verification',
            connections: 'Connections Analysis'
        };
        return titles[checkName] || checkName;
    }

    getCheckDetails(checkName, result) {
        switch (checkName) {
            case 'groupMembership':
                if (result.status === 'fail') {
                    const groups = result.details.affiliatedGroups.map(g => 
                        `<strong>${g.groupName}</strong> (ID: ${g.groupId})`
                    ).join(', ');
                    return `User is a member of blacklisted group(s): ${groups}`;
                }
                return `User is not a member of any blacklisted groups (${result.details.totalGroupsChecked} groups checked)`;

            case 'badges':
                if (result.details.error) {
                    return `Error checking badges: ${result.details.error}`;
                }
                return `Badge count: ${result.details.badgeCount} (Required: ${result.details.required}, Equivalent to ~${result.details.equivalentPages} pages)`;

            case 'inventory':
                if (result.details.error) {
                    return `Error checking inventory: ${result.details.error}`;
                }
                return result.details.message;

            case 'accountAge':
                if (result.details.error) {
                    return `Error checking account age: ${result.details.error}`;
                }
                return `Account age: ${result.details.accountAge} days (Required: ${result.details.required} days)`;

            case 'connections':
                if (result.details.error) {
                    return `Error checking connections: ${result.details.error}`;
                }
                if (result.status === 'fail') {
                    return `Found ${result.details.affiliatedConnections.length} connection(s) to blacklisted group members. Total friends: ${result.details.totalFriends}, Total followings: ${result.details.totalFollowings}`;
                }
                return `No connections to blacklisted group members found. Total friends: ${result.details.totalFriends}, Total followings: ${result.details.totalFollowings}`;

            default:
                return JSON.stringify(result.details, null, 2);
        }
    }

    generateAffiliatedMembersList(affiliatedMembers) {
        if (affiliatedMembers.length === 0) {
            return '';
        }

        const memberTags = affiliatedMembers.map(member => `
            <div class="member-tag" title="${member.groupName} - ${member.source}">
                ${member.displayName || member.username} (${member.source})
            </div>
        `).join('');

        return `
            <div class="affiliated-members">
                <h4>⚠️ Affiliated Blacklisted Members (${affiliatedMembers.length})</h4>
                <p>The following users are connected to the checked user and are members of blacklisted groups:</p>
                <div class="member-list">
                    ${memberTags}
                </div>
            </div>
        `;
    }

    showError(message) {
        // Remove existing error messages
        const existingErrors = document.querySelectorAll('.error-message');
        existingErrors.forEach(error => error.remove());

        // Create new error message
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.textContent = message;

        // Add after the last section
        const sections = document.querySelectorAll('section');
        const lastSection = sections[sections.length - 1];
        lastSection.appendChild(errorDiv);

        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (errorDiv.parentNode) {
                errorDiv.remove();
            }
        }, 5000);
    }
}

// Initialize the application when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.backgroundCheckApp = new BackgroundCheckApp();
});