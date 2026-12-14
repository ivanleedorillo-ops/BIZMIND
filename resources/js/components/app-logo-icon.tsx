import type { SVGAttributes } from 'react';
import { cn } from '@/lib/utils';

export type BrandVariant = 'primary' | 'light' | 'dark' | 'mono';

export default function AppLogoIcon({
    className,
    variant = 'primary',
    ...props
}: SVGAttributes<SVGElement> & { variant?: BrandVariant }) {
    if (variant === 'mono') {
        return (
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
                className={cn('size-8 shrink-0', className)}
                {...props}
            >
                <path
                    fill="currentColor"
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M5 6H16.5C19.26 6 21.5 8.24 21.5 11C21.5 12.75 20.59 14.29 19.21 15.17C21.22 16.03 22.6 18.02 22.6 20.35C22.6 23.47 20.07 26 16.95 26H5V6ZM9.5 10V13.8H15.8C16.9 13.8 17.8 12.95 17.8 11.9C17.8 10.85 16.9 10 15.8 10H9.5ZM9.5 17.7V22H16.4C17.61 22 18.6 21.04 18.6 19.85C18.6 18.66 17.61 17.7 16.4 17.7H9.5Z"
                />
                <rect
                    x="11.2"
                    y="18.6"
                    width="2.6"
                    height="2.6"
                    rx="0.5"
                    fill="currentColor"
                    fillOpacity="0.55"
                />
                <rect
                    x="14.6"
                    y="18.6"
                    width="2.6"
                    height="2.6"
                    rx="0.5"
                    fill="currentColor"
                    fillOpacity="0.8"
                />
                <rect
                    x="11.2"
                    y="10.6"
                    width="2.6"
                    height="2.6"
                    rx="0.5"
                    fill="currentColor"
                    fillOpacity="0.55"
                />
                <rect
                    x="14.6"
                    y="10.6"
                    width="2.4"
                    height="2.6"
                    rx="0.5"
                    fill="currentColor"
                    fillOpacity="0.8"
                />
                <rect
                    x="23"
                    y="4"
                    width="4.5"
                    height="4.5"
                    rx="1"
                    fill="currentColor"
                />
                <rect
                    x="20.2"
                    y="7.8"
                    width="2.4"
                    height="2.4"
                    rx="0.4"
                    fill="currentColor"
                    fillOpacity="0.65"
                />
            </svg>
        );
    }

    if (variant === 'light' || variant === 'dark') {
        const letterFill = variant === 'light' ? '#15382C' : '#F4F1E6';
        const nodeA = variant === 'light' ? '#2A8C66' : '#42B585';
        const nodeB = variant === 'light' ? '#4FB88A' : '#7DE0B5';
        const spark = variant === 'light' ? '#329F74' : '#A6EECA';
        const link = variant === 'light' ? '#63C79D' : '#59C99B';
        return (
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
                className={cn('size-8 shrink-0', className)}
                {...props}
            >
                <path
                    fill={letterFill}
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M5 6H16.5C19.26 6 21.5 8.24 21.5 11C21.5 12.75 20.59 14.29 19.21 15.17C21.22 16.03 22.6 18.02 22.6 20.35C22.6 23.47 20.07 26 16.95 26H5V6ZM9.5 10V13.8H15.8C16.9 13.8 17.8 12.95 17.8 11.9C17.8 10.85 16.9 10 15.8 10H9.5ZM9.5 17.7V22H16.4C17.61 22 18.6 21.04 18.6 19.85C18.6 18.66 17.61 17.7 16.4 17.7H9.5Z"
                />
                <rect
                    x="11.2"
                    y="18.6"
                    width="2.6"
                    height="2.6"
                    rx="0.5"
                    fill={nodeA}
                />
                <rect
                    x="14.6"
                    y="18.6"
                    width="2.6"
                    height="2.6"
                    rx="0.5"
                    fill={nodeB}
                />
                <rect
                    x="11.2"
                    y="10.6"
                    width="2.6"
                    height="2.6"
                    rx="0.5"
                    fill={nodeA}
                />
                <rect
                    x="14.6"
                    y="10.6"
                    width="2.4"
                    height="2.6"
                    rx="0.5"
                    fill={nodeB}
                />
                <rect
                    x="23"
                    y="4"
                    width="4.5"
                    height="4.5"
                    rx="1"
                    fill={spark}
                />
                <rect
                    x="20.2"
                    y="7.8"
                    width="2.4"
                    height="2.4"
                    rx="0.4"
                    fill={link}
                />
            </svg>
        );
    }

    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className={cn('pixel-mark size-8 shrink-0', className)}
            {...props}
        >
            <rect width="32" height="32" rx="6" fill="#15382C" />
            <rect
                x="0.75"
                y="0.75"
                width="30.5"
                height="30.5"
                rx="5.25"
                stroke="#2D624F"
                strokeWidth="1.5"
            />
            <path
                fill="#F4F1E6"
                fillRule="evenodd"
                clipRule="evenodd"
                d="M7 7H17.5C19.985 7 22 9.015 22 11.5C22 13.09 21.175 14.487 19.93 15.285C21.74 16.055 23 17.85 23 19.95C23 22.74 20.74 25 17.95 25H7V7ZM11 10.5V14H16.8C17.794 14 18.6 13.216 18.6 12.25C18.6 11.284 17.794 10.5 16.8 10.5H11ZM11 17.5V21.5H17.4C18.505 21.5 19.4 20.605 19.4 19.5C19.4 18.395 18.505 17.5 17.4 17.5H11Z"
            />
            <rect
                x="12.5"
                y="18.25"
                width="2.5"
                height="2.5"
                rx="0.5"
                fill="#42B585"
            />
            <rect
                x="15.75"
                y="18.25"
                width="2.5"
                height="2.5"
                rx="0.5"
                fill="#77D9AE"
            />
            <rect
                x="12.5"
                y="11"
                width="2.5"
                height="2.5"
                rx="0.5"
                fill="#42B585"
            />
            <rect
                x="15.75"
                y="11"
                width="2.25"
                height="2.5"
                rx="0.5"
                fill="#77D9AE"
            />
            <rect x="23" y="5" width="4" height="4" rx="1" fill="#A6EECA" />
            <rect
                x="20.5"
                y="8.5"
                width="2.2"
                height="2.2"
                rx="0.4"
                fill="#59C99B"
            />
        </svg>
    );
}
