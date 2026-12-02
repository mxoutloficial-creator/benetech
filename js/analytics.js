// Vercel Web Analytics initialization
// This file initializes Vercel Web Analytics for page view tracking

(function() {
  'use strict';
  
  // Initialize analytics queue
  window.va = window.va || function() {
    (window.vaq = window.vaq || []).push(arguments);
  };
  
  // Inject analytics script
  if (typeof window !== 'undefined') {
    // Set mode (auto-detects development vs production)
    window.vam = 'production';
    
    // Queue initial pageview
    window.va('pageview');
    
    // Create and inject the analytics script
    var script = document.createElement('script');
    script.defer = true;
    script.src = '/_vercel/insights/script.js';
    
    // Add error handling
    script.onerror = function() {
      console.debug('Vercel Analytics script could not be loaded');
    };
    
    // Append to head
    var firstScript = document.getElementsByTagName('script')[0];
    firstScript.parentNode.insertBefore(script, firstScript);
  }
})();
