"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/utils/cx";
import { styles } from "./button";

/**
 * A native <button> wearing the Untitled UI button styles.
 *
 * The regular `Button` is built on React Aria, which filters unknown DOM props
 * and swaps `onClick` for `onPress` — so it silently drops `formAction`. Server
 * actions attached per-button (the login form does this) need a real submit
 * button, so this shares the styling without the React Aria layer.
 */
export interface SubmitButtonProps
    extends ButtonHTMLAttributes<HTMLButtonElement> {
    size?: keyof typeof styles.sizes;
    color?: keyof typeof styles.colors;
    isLoading?: boolean;
    children?: ReactNode;
}

export const SubmitButton = ({
    size = "sm",
    color = "primary",
    isLoading = false,
    disabled,
    className,
    children,
    type = "submit",
    ...props
}: SubmitButtonProps) => (
    <button
        {...props}
        type={type}
        disabled={disabled || isLoading}
        data-loading={isLoading ? true : undefined}
        className={cx(
            styles.common.root,
            styles.sizes[size].root,
            styles.colors[color].root,
            isLoading && "pointer-events-none",
            className,
        )}
    >
        {isLoading && (
            <svg
                fill="none"
                data-icon="loading"
                viewBox="0 0 20 20"
                aria-hidden
                className={cx(styles.common.icon, "mr-1.5 animate-spin")}
            >
                <circle className="stroke-current opacity-30" cx="10" cy="10" r="8" fill="none" strokeWidth="2" />
                <circle
                    className="origin-center stroke-current"
                    cx="10"
                    cy="10"
                    r="8"
                    fill="none"
                    strokeWidth="2"
                    strokeDasharray="12.5 50"
                    strokeLinecap="round"
                />
            </svg>
        )}
        {children && (
            <span data-text className="transition-inherit-all px-0.5">
                {children}
            </span>
        )}
    </button>
);

export default SubmitButton;
