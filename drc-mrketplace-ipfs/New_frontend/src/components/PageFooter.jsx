import indiaGovLogo from "../assets/india-gov.png";
import myGovLogo from "../assets/mygov.png";
import dataGovLogo from "../assets/data-gov.png";
import nicLogo from "../assets/logo-nic-blue.png";
import cpgramsLogo from "../assets/cpgrams.png";
import g20Logo from "../assets/g20_logo.png";
import meityLogo from "../assets/Meity_logo.png";
import digitalIndiaLogo from "../assets/Digital-india-black.jpg";
import makeInIndiaLogo from "../assets/makeinindia.png";

const partnerLogos = [
  {
    alt: "India Government",
    href: "https://www.india.gov.in/",
    image: indiaGovLogo
  },
  {
    alt: "MyGov",
    href: "https://www.mygov.in/",
    image: myGovLogo
  },
  {
    alt: "Data.gov.in",
    href: "https://data.gov.in/",
    image: dataGovLogo
  },
  {
    alt: "National Informatics Centre",
    href: "http://www.nic.in/",
    image: nicLogo
  },
  {
    alt: "CPGRAMS",
    href: "https://pgportal.gov.in/",
    image: cpgramsLogo
  },
  {
    alt: "G20 India",
    href: "https://www.g20.org/",
    image: g20Logo
  },
  {
    alt: "MeitY",
    href: "https://meity.gov.in/",
    image: meityLogo
  },
  {
    alt: "Digital India",
    href: "https://digitalindia.gov.in/",
    image: digitalIndiaLogo
  },
  {
    alt: "Make in India",
    href: "https://www.makeinindia.com/",
    image: makeInIndiaLogo
  }
];

function FooterNavLink({ item, isLast }) {
  const content = item.href ? (
    <a href={item.href} target={item.external ? "_blank" : undefined} rel={item.external ? "noreferrer" : undefined}>
      {item.label}
    </a>
  ) : (
    <button type="button" onClick={item.onClick}>
      {item.label}
    </button>
  );

  return (
    <span className="footer-nav-item">
      {content}
      {!isLast ? <span className="footer-nav-separator">|</span> : null}
    </span>
  );
}

export default function PageFooter({ navLinks = [] }) {
  return (
    <footer className="portal-footer">
      <div className="footer-logo-band">
        <div className="footer-logo-grid">
          {partnerLogos.map((item) => (
            <a
              key={item.alt}
              className="footer-logo-card"
              href={item.href}
              target="_blank"
              rel="noreferrer"
              aria-label={item.alt}
            >
              <img src={item.image} alt={item.alt} />
            </a>
          ))}
        </div>
      </div>

      <div className="footer-nav-band">
        <div className="footer-nav-links">
          {navLinks.map((item, index) => (
            <FooterNavLink key={item.label} item={item} isLast={index === navLinks.length - 1} />
          ))}
        </div>
      </div>
    </footer>
  );
}
