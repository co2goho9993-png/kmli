import React, { StrictMode } from 'react';
/* 
  MONKEY-PATCH: Yandex V3 does not natively allow WebGL buffer preservation.
  We force it globally so screenshot tools can capture the map background.
*/
(function() {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, attributes) {
        if (type === 'webgl' || type === 'webgl2') {
            attributes = attributes || {};
            attributes.preserveDrawingBuffer = true;
        }
        return originalGetContext.call(this, type, attributes);
    };
})();

import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
