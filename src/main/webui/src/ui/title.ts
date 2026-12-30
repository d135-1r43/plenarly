import { useEffect } from 'react';

/** Names the page in the browser's tab and history. Screen readers read it first. */
export function useTitle(name?: string | null) {
  useEffect(() => { document.title = name ? `${name} · Plenarly` : 'Plenarly'; }, [name]);
}
