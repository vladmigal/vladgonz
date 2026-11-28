class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <header>
        <div class="site-identity">
          <a href="https://youtu.be/byk9a1Mmf58?si=FRcVi2BZJMF6iHc3" target="_blank" rel="noopener">
            <img src="img/carlson-144-v2.jpg" alt="Profile" width="48" height="48" fetchpriority="high">
          </a>
          <h1>Vladimir Migal</h1>
        </div>
      </header>
    `;
  }
}

customElements.define('site-header', SiteHeader);
