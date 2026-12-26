import { configure } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Screens load on demand, which can take more than the usual second when the
// whole suite runs on a busy machine.
configure({ asyncUtilTimeout: 5000 });
