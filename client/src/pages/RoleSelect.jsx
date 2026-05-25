import { Container, Row, Col, Card, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import AppNavbar from '../components/AppNavbar';

const roles = [
  {
    key: 'admin',
    title: 'Admin',
    desc: 'Residents, rooms, managers, and EB calculation for the whole property.',
    to: '/login/admin',
    variant: 'eb-primary',
  },
  {
    key: 'manager',
    title: 'Manager',
    desc: 'Mark attendance, manage residents in rooms, and run room-wise bills.',
    to: '/login/manager',
    variant: 'eb-secondary',
  },
  {
    key: 'resident',
    title: 'Resident',
    desc: 'View attendance, download bill PDF, and pay online.',
    to: '/login/resident',
    variant: 'eb-secondary',
  },
];

export default function RoleSelect() {
  return (
    <>
      <AppNavbar />
      <Container className="pb-5">
        <div className="text-center mb-5">
          <h1 className="display-5 fw-bold">Smart Electricity Bill</h1>
          <p className="text-muted-custom lead mb-0">PG &amp; Hostels — attendance-based fair billing</p>
        </div>
        <Row className="g-4 justify-content-center">
          {roles.map((r) => (
            <Col key={r.key} md={4}>
              <Card className="eb-card h-100 text-light shadow">
                <Card.Body className="d-flex flex-column">
                  <Card.Title className="fs-4">{r.title}</Card.Title>
                  <Card.Text className="text-muted-custom flex-grow-1">{r.desc}</Card.Text>
                  <Button
  as={Link}
  to={r.to}
  className={
    r.variant === 'eb-primary'
      ? 'btn-eb-primary'
      : 'btn-eb-secondary'
  }
>
  {r.title} login
</Button>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      </Container>
    </>
  );
}
