'use client';
import type {ComponentProps} from 'react';
import {Disclosure} from '@/components/ui/disclosure';
import styles from './dictionary.module.css';

// Shared neutral reference surfaces; behaviour stays in the accessible disclosure.
export function ReferenceSection({tone='neutral',className='',...props}:ComponentProps<typeof Disclosure>&{tone?:'neutral'|'notes'|'related'}){
 return <Disclosure {...props} className={`${styles.referenceSection} ${styles[tone]} ${className}`}/>;
}
