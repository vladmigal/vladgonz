class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <header>
        <div class="site-identity">
          <a href="https://youtu.be/byk9a1Mmf58?si=FRcVi2BZJMF6iHc3" target="_blank" rel="noopener">
            <img src="img/carlson.JPG" alt="Profile" width="48" height="48">
          </a>
          <h1>Vladimir Migal</h1>
        </div>
      </header>
    `;
  }
}

customElements.define('site-header', SiteHeader);
