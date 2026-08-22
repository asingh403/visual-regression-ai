import { useEffect, useState } from 'react';
export function usePreview(file?: File) { const [url, setUrl] = useState<string>(); useEffect(() => { if (!file) { setUrl(undefined); return; } const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]); return url; }
