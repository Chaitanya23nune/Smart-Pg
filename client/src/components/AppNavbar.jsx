import { Container, Navbar, Nav, Button } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AppNavbar({ title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const dash = user?.role === 'admin' ? '/admin' : user?.role === 'manager' ? '/manager' : '/resident';

  return (
    <Navbar expand="lg" className="eb-navbar mb-4" variant="eb-table">
      <Container>
        <Navbar.Brand as={Link} to="/" className="fw-bold">
          ⚡ Smart EB
        </Navbar.Brand>
        {title && <span className="text-muted-custom small ms-2 d-none d-md-inline">{title}</span>}
        <Navbar.Toggle />
        <Navbar.Collapse className="justify-content-end">
          <Nav className="align-items-lg-center gap-2">
            {user && (
              <>
                <span className="text-muted-custom small">{user.name}</span>
                <Button variant="btn-light" size="sm" as={Link} to={dash}>
                  Dashboard
                </Button>
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                >
                  Log out
                </Button>
              </>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
