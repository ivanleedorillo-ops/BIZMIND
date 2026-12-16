import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import type { ErrorInfo, ReactNode } from 'react';
import { Component } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type ErrorBoundaryProps = {
    children: ReactNode;
    title?: string;
    description?: string;
    compact?: boolean;
    className?: string;
    onReset?: () => void;
    resetKey?: string | number;
};

type ErrorBoundaryState = {
    hasError: boolean;
};

export class ErrorBoundary extends Component<
    ErrorBoundaryProps,
    ErrorBoundaryState
> {
    state: ErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error(
            'BIZMIND view recovered from a render error',
            error,
            info.componentStack,
        );
    }

    componentDidUpdate(previous: ErrorBoundaryProps) {
        if (this.state.hasError && previous.resetKey !== this.props.resetKey) {
            this.setState({ hasError: false });
        }
    }

    private handleRetry = () => {
        this.props.onReset?.();
        this.setState({ hasError: false });
    };

    private handleReload = () => {
        window.location.reload();
    };

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <div
                role="alert"
                data-testid="error-boundary"
                className={cn(
                    'space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 text-sm',
                    this.props.compact ? 'p-3.5' : 'p-5 md:p-6',
                    this.props.className,
                )}
            >
                <div className="flex items-start gap-3">
                    <AlertTriangle
                        aria-hidden="true"
                        className="mt-0.5 size-5 shrink-0 text-destructive"
                    />
                    <div className="space-y-1">
                        <h2 className="font-semibold text-foreground">
                            {this.props.title ??
                                'This view could not be displayed'}
                        </h2>
                        <p className="text-muted-foreground">
                            {this.props.description ??
                                'Your saved data is unchanged. Try again, or reload the page if the problem continues.'}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 pl-8">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={this.handleRetry}
                    >
                        <RotateCcw aria-hidden="true" className="size-3.5" />
                        Try again
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={this.handleReload}
                    >
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                        Reload page
                    </Button>
                </div>
            </div>
        );
    }
}
