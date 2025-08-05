/**
 * MapExplorer - A Cordova mapping application
 * Features: Place search, distance calculation, location services
 */

class MapExplorer {
    constructor() {
        this.map = null;
        this.userLocation = null;
        this.searchMarkers = [];
        this.distanceMarkers = [];
        this.distanceLine = null;
        this.selectedPoints = [];
        this.searchTimeout = null;
        
        // Initialize the app when device is ready
        document.addEventListener('deviceready', this.onDeviceReady.bind(this), false);
        
        // Initialize DOM event listeners
        this.initializeEventListeners();
    }
    
    /**
     * Cordova deviceready event handler
     * This is called when Cordova is fully loaded and ready to use
     */
    onDeviceReady() {
    console.log('Running cordova-' + cordova.platformId + '@' + cordova.version);
        
        // Update device status
        const statusElement = document.getElementById('deviceStatus');
        statusElement.innerHTML = `
            <div class="inline-flex items-center space-x-2 text-sm text-green-600">
                <div class="w-2 h-2 bg-green-500 rounded-full"></div>
                <span>App ready!</span>
            </div>
        `;
        
        // Request location permission immediately for better UX
        this.requestLocationPermission();
    }
    
    /**
     * Initialize all DOM event listeners
     */
    initializeEventListeners() {
        // Welcome page - Get Started button
        const getStartedBtn = document.getElementById('getStartedBtn');
        if (getStartedBtn) {
            getStartedBtn.addEventListener('click', this.showMainPage.bind(this));
        }
        
        // Main page - Search input
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', this.handleSearchInput.bind(this));
            searchInput.addEventListener('focus', this.showSearchResults.bind(this));
            searchInput.addEventListener('blur', () => {
                // Delay hiding to allow click on results
                setTimeout(() => this.hideSearchResults(), 200);
            });
        }
        
        // Location button
        const locationBtn = document.getElementById('locationBtn');
        if (locationBtn) {
            locationBtn.addEventListener('click', this.goToUserLocation.bind(this));
        }
        
        // Distance calculation clear button
        const clearDistanceBtn = document.getElementById('clearDistanceBtn');
        if (clearDistanceBtn) {
            clearDistanceBtn.addEventListener('click', this.clearDistanceCalculation.bind(this));
        }
    }
    
    /**
     * Show the main page and initialize the map
     */
    showMainPage() {
        const welcomePage = document.getElementById('welcomePage');
        const mainPage = document.getElementById('mainPage');
        
        welcomePage.classList.add('hidden');
        mainPage.classList.remove('hidden');
        
        // Initialize map after DOM is updated
        setTimeout(() => {
            this.initializeMap();
        }, 100);
    }
    
    /**
     * Initialize the Leaflet map with OpenStreetMap tiles
     */
    initializeMap() {
        // Create map instance
        this.map = L.map('map').setView([9.02, 38.74], 13); // Default to New York City
        
        // Add OpenStreetMap tile layer
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19,
            tileSize: 256,
            zoomOffset: 0
        }).addTo(this.map);
        
        // Add click handler for distance calculation
        this.map.on('click', this.handleMapClick.bind(this));
        
        // Try to get user location and center map
        this.getCurrentLocation();
    }
    
    /**
     * Request location permission from the user
     */
    requestLocationPermission() {
        if (navigator.geolocation) {
            const options = {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 300000 // 5 minutes
            };
            
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    this.userLocation = {
                        lat: position.coords.latitude,
                        lng: position.coords.longitude
                    };
                    console.log('Location permission granted:', this.userLocation);
                },
                (error) => {
                    console.log('Location permission denied or error:', error.message);
                    this.handleLocationError(error);
                },
                options
            );
        }
    }
    
    /**
     * Get current location and center the map
     */
    getCurrentLocation() {
        if (!navigator.geolocation) {
            this.showLocationError('Geolocation is not supported by this device.');
            return;
        }
        
        const options = {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 300000
        };
        
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                
                this.userLocation = { lat, lng };
                
                if (this.map) {
                    this.map.setView([lat, lng], 15);
                    
                    // Add user location marker
                    const userIcon = L.divIcon({
                        className: 'user-location-marker',
                        html: `<div class="w-4 h-4 bg-blue-500 border-2 border-white rounded-full shadow-lg"></div>`,
                        iconSize: [16, 16],
                        iconAnchor: [8, 8]
                    });
                    
                    L.marker([lat, lng], { icon: userIcon })
                        .addTo(this.map)
                        .bindPopup('Your Location')
                        .openPopup();
                }
            },
            (error) => {
                this.handleLocationError(error);
            },
            options
        );
    }
    
    /**
     * Handle location errors
     */
    handleLocationError(error) {
        let message = 'Unable to get your location.';
        
        switch (error.code) {
            case error.PERMISSION_DENIED:
                message = 'Location access denied by user.';
                break;
            case error.POSITION_UNAVAILABLE:
                message = 'Location information is unavailable.';
                break;
            case error.TIMEOUT:
                message = 'Location request timed out.';
                break;
        }
        
        this.showLocationError(message);
    }
    
    /**
     * Show location error message
     */
    showLocationError(message) {
        console.log('Location error:', message);
        // You could show a toast notification here
    }
    
    /**
     * Go to user's current location
     */
    goToUserLocation() {
        if (this.userLocation && this.map) {
            this.map.setView([this.userLocation.lat, this.userLocation.lng], 15);
        } else {
            this.getCurrentLocation();
        }
    }
    
    /**
     * Handle search input with debouncing
     */
    handleSearchInput(event) {
        const query = event.target.value.trim();
        
        // Clear previous timeout
        if (this.searchTimeout) {
            clearTimeout(this.searchTimeout);
        }
        
        if (query.length < 3) {
            this.hideSearchResults();
            return;
        }
        
        // Debounce search requests
        this.searchTimeout = setTimeout(() => {
            this.searchPlaces(query);
        }, 500);
    }
    
    /**
     * Search for places using Nominatim API
     */
    async searchPlaces(query) {
        try {
            const response = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`
            );
            
            if (!response.ok) {
                throw new Error('Search request failed');
            }
            
            const results = await response.json();
            this.displaySearchResults(results);
            
        } catch (error) {
            console.error('Search error:', error);
            this.showSearchError();
        }
    }
    
    /**
     * Display search results in the dropdown
     */
    displaySearchResults(results) {
        const resultsContainer = document.getElementById('searchResults');
        
        if (results.length === 0) {
            resultsContainer.innerHTML = `
                <div class="p-4 text-gray-500 text-center">
                    No places found
                </div>
            `;
        } else {
            resultsContainer.innerHTML = results.map(result => `
                <div class="search-result-item p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0" 
                     data-lat="${result.lat}" 
                     data-lng="${result.lon}"
                     data-name="${result.display_name}">
                    <div class="font-medium text-gray-800">${result.display_name.split(',')[0]}</div>
                    <div class="text-sm text-gray-500">${result.display_name}</div>
                </div>
            `).join('');
            
            // Add click listeners to results
            resultsContainer.querySelectorAll('.search-result-item').forEach(item => {
                item.addEventListener('click', this.handleSearchResultClick.bind(this));
            });
        }
        
        this.showSearchResults();
    }
    
    /**
     * Handle click on search result
     */
    handleSearchResultClick(event) {
        const lat = parseFloat(event.currentTarget.dataset.lat);
        const lng = parseFloat(event.currentTarget.dataset.lng);
        const name = event.currentTarget.dataset.name;
        
        // Clear previous search markers
        this.clearSearchMarkers();
        
        // Fly to location
        this.map.flyTo([lat, lng], 15, {
            animate: true,
            duration: 1.5
        });
        
        // Add marker
        // Use a nice icon for the search result marker
        const markerIcon = L.icon({
            iconUrl: 'img/location.png', // Make sure this icon exists in your project
            iconSize: [32, 40],
            iconAnchor: [16, 40],
            popupAnchor: [0, -36],
        });

        const marker = L.marker([lat, lng], { icon: markerIcon })
            .addTo(this.map)
            .bindPopup(name)
            .openPopup();
        
        this.searchMarkers.push(marker);
        
        // Clear search input and hide results
        // document.getElementById('searchInput').value = '';
        this.hideSearchResults();
    }
    
    /**
     * Show search results dropdown
     */
    showSearchResults() {
        document.getElementById('searchResults').classList.remove('hidden');
    }
    
    /**
     * Hide search results dropdown
     */
    hideSearchResults() {
        document.getElementById('searchResults').classList.add('hidden');
    }
    
    /**
     * Show search error
     */
    showSearchError() {
        const resultsContainer = document.getElementById('searchResults');
        resultsContainer.innerHTML = `
            <div class="p-4 text-red-500 text-center">
                Search failed. Please try again.
            </div>
        `;
        this.showSearchResults();
    }
    
    /**
     * Handle map click for distance calculation
     */
    handleMapClick(event) {
        const { lat, lng } = event.latlng;
        
        if (this.selectedPoints.length < 2) {
            // Add point for distance calculation
            const marker = L.marker([lat, lng], {
                icon: L.divIcon({
                    className: 'distance-marker',
                    html: `<div class="w-6 h-6 bg-red-500 border-2 border-white rounded-full shadow-lg flex items-center justify-center text-white text-xs font-bold">${this.selectedPoints.length + 1}</div>`,
                    iconSize: [24, 24],
                    iconAnchor: [12, 12]
                })
            }).addTo(this.map);
            
            this.distanceMarkers.push(marker);
            this.selectedPoints.push({ lat, lng });
            
            if (this.selectedPoints.length === 2) {
                this.calculateDistance();
            } else {
                this.showDistancePanel();
                this.updateDistanceInfo('Click on a second point to calculate distance.');
            }
        } else {
            this.clearDistanceCalculation();
            // Add point for distance calculation
            const marker = L.marker([lat, lng], {
                icon: L.divIcon({
                    className: 'distance-marker',
                    html: `<div class="w-6 h-6 bg-red-500 border-2 border-white rounded-full shadow-lg flex items-center justify-center text-white text-xs font-bold">${this.selectedPoints.length + 1}</div>`,
                    iconSize: [24, 24],
                    iconAnchor: [12, 12]
                })
            }).addTo(this.map);
            
            this.distanceMarkers.push(marker);
            this.selectedPoints.push({ lat, lng });
            this.showDistancePanel();
            this.updateDistanceInfo('Click on a second point to calculate distance.');
        }
    }
    
    /**
     * Calculate distance between two points
     */
    calculateDistance() {
        const [point1, point2] = this.selectedPoints;
        
        // Calculate distance using Haversine formula
        const distance = this.haversineDistance(point1, point2);
        
        // Draw line between points
        this.distanceLine = L.polyline([
            [point1.lat, point1.lng],
            [point2.lat, point2.lng]
        ], {
            color: 'red',
            weight: 3,
            opacity: 0.7,
            dashArray: '5, 10'
        }).addTo(this.map);
        
        // Show distance info
        this.updateDistanceInfo(`
            <div class="space-y-2">
                <div class="font-semibold text-gray-800">Distance: ${distance.toFixed(2)} km</div>
                <div class="text-sm text-gray-600">Straight line distance between the two points</div>
            </div>
        `);
    }
    
    /**
     * Calculate distance using Haversine formula
     */
    haversineDistance(point1, point2) {
        const R = 6371; // Earth's radius in kilometers
        const dLat = this.toRadians(point2.lat - point1.lat);
        const dLng = this.toRadians(point2.lng - point1.lng);
        
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(this.toRadians(point1.lat)) * Math.cos(this.toRadians(point2.lat)) *
                  Math.sin(dLng / 2) * Math.sin(dLng / 2);
        
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        
        return R * c;
    }
    
    /**
     * Convert degrees to radians
     */
    toRadians(degrees) {
        return degrees * (Math.PI / 180);
    }
    
    /**
     * Show distance calculation panel
     */
    showDistancePanel() {
        document.getElementById('distancePanel').classList.remove('hidden');
    }
    
    /**
     * Update distance info text
     */
    updateDistanceInfo(html) {
        document.getElementById('distanceInfo').innerHTML = html;
    }
    
    /**
     * Clear distance calculation
     */
    clearDistanceCalculation() {
        // Remove markers
        this.distanceMarkers.forEach(marker => {
            this.map.removeLayer(marker);
        });
        
        // Remove line
        if (this.distanceLine) {
            this.map.removeLayer(this.distanceLine);
            this.distanceLine = null;
        }
        
        // Reset arrays
        this.distanceMarkers = [];
        this.selectedPoints = [];
        
        // Hide panel
        document.getElementById('distancePanel').classList.add('hidden');
    }
    
    /**
     * Clear search markers
     */
    clearSearchMarkers() {
        this.searchMarkers.forEach(marker => {
            this.map.removeLayer(marker);
        });
        this.searchMarkers = [];
    }
}

// Initialize the app
const mapExplorer = new MapExplorer();