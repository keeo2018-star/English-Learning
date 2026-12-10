'use client';
import {useInputModality} from './use-input-modality';
import type { ComponentProps } from 'react';

export function Select({ className, ...props }: ComponentProps<'select'>) {
  const modality=useInputModality();
  return <select data-input-modality={modality} {...props} className={['wb-select', className].filter(Boolean).join(' ')} />;
}
