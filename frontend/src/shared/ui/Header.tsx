import React from 'react';

export function Header({ doctor, navigate }: { doctor: boolean; navigate: (url: string) => void }) {
  function link(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      event.preventDefault();
      navigate(event.currentTarget.pathname);
    }
  }
  return <header className="site-header"><div className="header-inner">
    <a className="brand" href="/patient" onClick={link} aria-label="MediBrief AI home">
      <span className="brand-mark" aria-hidden="true"><i/><i/><i/><i/></span>
      <span>MediBrief <b>AI</b></span>
    </a>
    <nav aria-label="Portals"><a href="/patient" onClick={link} aria-current={!doctor ? 'page' : undefined}>Patient portal</a>
      <a href="/doctor" onClick={link} aria-current={doctor ? 'page' : undefined}>Staff workspace</a></nav>
    <span className="demo-label">Synthetic demo</span>
  </div></header>;
}
