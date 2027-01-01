/** True in a production build. Debug-only routes answer 404 when it is. */
export const isProductionRuntime = (): boolean => process.env.NODE_ENV === 'production';
