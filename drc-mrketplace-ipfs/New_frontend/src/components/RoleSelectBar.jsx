export default function RoleSelectBar({ selectedRole, onChangeRole, activeSection, onSectionChange }) {
  return (
    <header className="home-topbar">
      <div className="brand">Digital Land Records Portal</div>
       <nav className="home-nav">
        <button
          className={activeSection === "home" ? "active" : ""}
          onClick={() => onSectionChange("home")}
        >
          Home
        </button>
        <button
          className={activeSection === "about" ? "active" : ""}
          onClick={() => onSectionChange("about")}
        >
          About Us
        </button>
        <button
          className={activeSection === "contact" ? "active" : ""}
          onClick={() => onSectionChange("contact")}
        >
          Contact Us
        </button>
      </nav>
      <div className="role-select-wrap">
        <label htmlFor="roleSelect">Select Role:</label>
        <select id="roleSelect" value={selectedRole} onChange={(e) => onChangeRole(e.target.value)}>
          <option value="admin">Admin</option>
          {/* <option value="authority">Authority</option>
          <option value="registrar">Registrar</option> */}
          <option value="citizen">Citizen</option>
          {/* <option value="developer">Developer</option> */}
        </select>
      </div>
    </header>
  );
}

