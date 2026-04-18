import React from 'react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        this.setState({ error, errorInfo });
        console.error('ErrorBoundary caught an error', error, errorInfo);

        window.__LAST_MAP_ERROR = {
            message: error.toString(),
            stack: errorInfo?.componentStack
        };

        try {
            fetch('http://localhost:5174/log', {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: `Error: ${error.toString()}\nStack: ${errorInfo?.componentStack}`
            }).catch(() => {});
        } catch (e) {}
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: '20px', background: '#331111', color: 'white', height: '100%', overflow: 'auto', zIndex: 99999, position: 'relative' }}>
                    <h1 style={{ color: '#ffaaaa' }}>MapComponent crashed</h1>
                    <h2 style={{ color: '#ff9999' }}>{this.state.error?.toString()}</h2>
                    <pre style={{ color: '#cccccc', whiteSpace: 'pre-wrap', fontSize: '12px' }}>
                        {this.state.error?.stack}
                    </pre>
                    <br />
                    <pre style={{ color: '#aaaaff', whiteSpace: 'pre-wrap', fontSize: '11px' }}>
                        {this.state.errorInfo?.componentStack}
                    </pre>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
