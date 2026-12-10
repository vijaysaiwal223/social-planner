import type { ReactNode } from "react";
import { AlertCircle, CheckCircle, InfoCircle } from "@untitledui/icons";
import { cx } from "@/utils/cx";

/**
 * Inline status message. Mirrors the API the app already used (variant +
 * className + children) so call sites did not have to change shape.
 */
export type AlertVariant = "success" | "error" | "info" | "warning";

const styles: Record<
    AlertVariant,
    { root: string; icon: string; Icon: typeof CheckCircle }
> = {
    success: {
        root: "bg-success-primary border-secondary text-success-primary",
        icon: "text-fg-success-primary",
        Icon: CheckCircle,
    },
    error: {
        root: "bg-error-primary border-error text-error-primary",
        icon: "text-fg-error-primary",
        Icon: AlertCircle,
    },
    warning: {
        root: "bg-warning-primary border-secondary text-warning-primary",
        icon: "text-fg-warning-primary",
        Icon: AlertCircle,
    },
    info: {
        root: "bg-secondary border-secondary text-secondary",
        icon: "text-fg-quaternary",
        Icon: InfoCircle,
    },
};

export const Alert = ({
    variant = "info",
    className,
    children,
}: {
    variant?: AlertVariant;
    className?: string;
    children: ReactNode;
}) => {
    const style = styles[variant] ?? styles.info;
    const Icon = style.Icon;

    return (
        <div
            role="alert"
            className={cx(
                "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
                style.root,
                className,
            )}
        >
            <Icon aria-hidden className={cx("mt-0.5 size-4 shrink-0", style.icon)} />
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    );
};

export default Alert;
