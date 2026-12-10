/**
 * Google's brand mark. @untitledui/icons ships no brand logos (only
 * GoogleChrome), so the multi-colour "G" is inlined here.
 */
export const GoogleIcon = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
        <path
            fill="#4285F4"
            d="M23.52 12.273c0-.851-.076-1.67-.218-2.455H12v4.642h6.458a5.52 5.52 0 0 1-2.394 3.622v3.01h3.878c2.269-2.088 3.578-5.165 3.578-8.82z"
        />
        <path
            fill="#34A853"
            d="M12 24c3.24 0 5.956-1.075 7.942-2.908l-3.878-3.01c-1.075.72-2.45 1.145-4.064 1.145-3.126 0-5.771-2.11-6.715-4.947H1.276v3.109A11.995 11.995 0 0 0 12 24z"
        />
        <path
            fill="#FBBC05"
            d="M5.285 14.28a7.213 7.213 0 0 1 0-4.56V6.611H1.276a11.999 11.999 0 0 0 0 10.778l4.009-3.109z"
        />
        <path
            fill="#EA4335"
            d="M12 4.773c1.762 0 3.343.606 4.587 1.795l3.442-3.442C17.951 1.19 15.235 0 12 0A11.995 11.995 0 0 0 1.276 6.611l4.009 3.109C6.229 6.883 8.874 4.773 12 4.773z"
        />
    </svg>
);

export default GoogleIcon;
