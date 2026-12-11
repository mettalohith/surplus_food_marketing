export const LoadingSpinner = ({ label = 'Loading...' }) => (
  <div className="flex flex-col items-center justify-center py-12 gap-gutter-sm text-on-surface-variant">
    <span className="w-8 h-8 rounded-full border-2 border-outline-variant border-t-primary animate-spin" />
    <span className="text-body-sm font-medium">{label}</span>
  </div>
);

export default LoadingSpinner;
