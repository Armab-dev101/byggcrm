/**
 * Menu component for CRM Application
 */

class MenuComponent {
    constructor() {
        this.menuItems = [
            { icon: 'fa-tachometer-alt', text: 'Dashboard', href: '/dashboard' },
            { icon: 'fa-users', text: 'Clients', href: '/clients' },
            { icon: 'fa-file-invoice', text: 'Quotes', href: '/quotes' },
            { icon: 'fa-box', text: 'Products', href: '/products' },
            { icon: 'fa-cog', text: 'Settings', href: '/settings' }
        ];
    }

    /**
     * Get menu items including admin dashboard for admin users
     */
    getMenuItems(user) {
        const baseItems = [...this.menuItems];
        
        // Add admin dashboard for admin users
        if (user && ['superadmin', 'admin', 'csm'].includes(user.user_type)) {
            // Insert admin dashboard after regular dashboard
            baseItems.splice(1, 0, { 
                icon: 'fa-shield-alt', 
                text: 'Admin Dashboard', 
                href: '/admin',
                adminOnly: true 
            });
        }
        
        return baseItems;
    }

    /**
     * Get current page path
     */
    getCurrentPath() {
        return window.location.pathname;
    }

    /**
     * Check if menu item is active
     */
    isActive(href) {
        const currentPath = this.getCurrentPath();
        // Extract page name from href (e.g., '/dashboard' -> 'dashboard')
        const targetPage = href.split('/').filter(part => part).pop();
        
        // Check if current path contains the target page
        // Supports both /pages/dashboard/ and /dashboard formats
        return currentPath.includes(`/pages/${targetPage}/`) || 
               currentPath.includes(`/${targetPage}`) ||
               (currentPath === '/' && targetPage === 'dashboard'); // Handle root redirect to dashboard
    }

    /**
     * Render menu HTML
     */
    async render() {
        const user = window.authManager.getUser();
        const currentPath = this.getCurrentPath();
        const menuItems = this.getMenuItems(user);

        const menuHTML = `
            <div class="sidebar">
                <div>
                    <div class="sidebar-title">
                        <img src="/assets/images/2.png" alt="ByggCRM" class="sidebar-logo" />
                    </div>
                    <nav class="sidebar-menu">
                        ${menuItems.map(item => `
                            <a href="${item.href}" class="${this.isActive(item.href) ? 'active' : ''}" ${item.adminOnly ? 'title="Admin Only"' : ''}>
                                <i class="fas ${item.icon}"></i>
                                <span>${item.text}</span>
                            </a>
                        `).join('')}
                        
                        <a href="#" onclick="MenuComponent.logout(); return false;" class="logout-link">
                            <i class="fas fa-sign-out-alt"></i>
                            <span>Log Out</span>
                        </a>
                    </nav>
                </div>
                
                <div class="bottom-actions">
                    <button class="theme-toggle-btn" onclick="MenuComponent.toggleTheme()" title="Toggle theme">
                        <i class="fas fa-moon" id="theme-icon"></i>
                    </button>
                </div>
            </div>
        `;

        return menuHTML;
    }

    /**
     * Initialize menu
     */
    async init() {
        const menuContainer = document.getElementById('menu-container');
        if (!menuContainer) {
            console.error('Menu container not found');
            return;
        }

        menuContainer.innerHTML = await this.render();
        this.updateThemeIcon();
    }

    /**
     * Update theme icon
     */
    updateThemeIcon() {
        const icon = document.getElementById('theme-icon');
        if (icon) {
            const theme = Utils.theme.get();
            icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }

    /**
     * Static method to toggle theme
     */
    static toggleTheme() {
        Utils.theme.toggle();
        window.menuComponent.updateThemeIcon();
    }

    /**
     * Static method to logout
     */
    static async logout() {
        if (confirm('Are you sure you want to logout?')) {
            await window.authManager.logout();
        }
    }
}

// Create global instance and initialize on DOM load
window.menuComponent = new MenuComponent();

document.addEventListener('DOMContentLoaded', async () => {
    // Skip menu on login/register pages
    const currentPath = window.location.pathname;
    if (currentPath === '/login' || currentPath === '/register' || currentPath.includes('/login/') || currentPath.includes('/register/')) {
        return;
    }

    await window.menuComponent.init();
}); 