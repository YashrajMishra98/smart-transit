// MongoDB initialization script
// Creates demo users, routes, and buses for local development

db = db.getSiblingDB('smart_transit');

// Create indexes
db.users.createIndex({ email: 1 }, { unique: true });
db.buses.createIndex({ busNumber: 1 }, { unique: true });
db.buses.createIndex({ licensePlate: 1 }, { unique: true });
db.routes.createIndex({ routeNumber: 1 }, { unique: true });
db.locationhistories.createIndex({ busId: 1, timestamp: -1 });

print('✅ Indexes created');

// Note: Demo users are created via the /api/admin/users endpoint
// or through the app's registration flow.
// Passwords are bcrypt-hashed — use the app to create accounts.

// Seed demo routes
const routesExist = db.routes.countDocuments();
if (routesExist === 0) {
  db.routes.insertMany([
    {
      routeNumber: '101',
      name: 'City Center Express',
      description: 'Express route connecting major city landmarks',
      color: '#3B82F6',
      estimatedDuration: 45,
      distance: 18.5,
      frequency: 15,
      isActive: true,
      operatingHours: { start: '05:30', end: '23:00' },
      stops: [
        { name: 'Central Station', latitude: 28.6139, longitude: 77.2090, sequenceNumber: 1, scheduledArrival: '06:00' },
        { name: 'Parliament Street', latitude: 28.6200, longitude: 77.2100, sequenceNumber: 2, scheduledArrival: '06:07' },
        { name: 'Connaught Place', latitude: 28.6270, longitude: 77.2190, sequenceNumber: 3, scheduledArrival: '06:12' },
        { name: 'Karol Bagh', latitude: 28.6520, longitude: 77.1910, sequenceNumber: 4, scheduledArrival: '06:22' },
        { name: 'Rajouri Garden', latitude: 28.6490, longitude: 77.1220, sequenceNumber: 5, scheduledArrival: '06:35' },
        { name: 'Dwarka Mor', latitude: 28.6170, longitude: 77.0590, sequenceNumber: 6, scheduledArrival: '06:45' },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      routeNumber: '202',
      name: 'North-South Corridor',
      description: 'Connects north Delhi to south Delhi hubs',
      color: '#10B981',
      estimatedDuration: 60,
      distance: 24.0,
      frequency: 20,
      isActive: true,
      operatingHours: { start: '06:00', end: '22:30' },
      stops: [
        { name: 'Rohini Sector 18', latitude: 28.7500, longitude: 77.0630, sequenceNumber: 1, scheduledArrival: '06:00' },
        { name: 'Pitampura', latitude: 28.7020, longitude: 77.1280, sequenceNumber: 2, scheduledArrival: '06:12' },
        { name: 'Azadpur', latitude: 28.7060, longitude: 77.1760, sequenceNumber: 3, scheduledArrival: '06:22' },
        { name: 'Civil Lines', latitude: 28.6840, longitude: 77.2230, sequenceNumber: 4, scheduledArrival: '06:30' },
        { name: 'ISBT Kashmere Gate', latitude: 28.6670, longitude: 77.2280, sequenceNumber: 5, scheduledArrival: '06:38' },
        { name: 'Lajpat Nagar', latitude: 28.5680, longitude: 77.2430, sequenceNumber: 6, scheduledArrival: '06:55' },
        { name: 'Greater Kailash', latitude: 28.5380, longitude: 77.2430, sequenceNumber: 7, scheduledArrival: '07:00' },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      routeNumber: '303',
      name: 'Airport Shuttle',
      description: 'Direct service to Indira Gandhi International Airport',
      color: '#8B5CF6',
      estimatedDuration: 75,
      distance: 32.0,
      frequency: 30,
      isActive: true,
      operatingHours: { start: '04:00', end: '00:00' },
      stops: [
        { name: 'New Delhi Railway Station', latitude: 28.6420, longitude: 77.2200, sequenceNumber: 1, scheduledArrival: '04:00' },
        { name: 'Connaught Place', latitude: 28.6270, longitude: 77.2190, sequenceNumber: 2, scheduledArrival: '04:15' },
        { name: 'Dhaula Kuan', latitude: 28.5880, longitude: 77.1680, sequenceNumber: 3, scheduledArrival: '04:35' },
        { name: 'IGI Airport T1', latitude: 28.5625, longitude: 77.1000, sequenceNumber: 4, scheduledArrival: '05:05' },
        { name: 'IGI Airport T2', latitude: 28.5570, longitude: 77.0940, sequenceNumber: 5, scheduledArrival: '05:10' },
        { name: 'IGI Airport T3', latitude: 28.5561, longitude: 77.0999, sequenceNumber: 6, scheduledArrival: '05:15' },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    }
  ]);
  print('✅ Demo routes seeded');
}

// Seed demo buses
const busesExist = db.buses.countDocuments();
if (busesExist === 0) {
  db.buses.insertMany([
    { busNumber: 'DL-1001', licensePlate: 'DL01AB1001', capacity: 45, status: 'inactive', fuelType: 'diesel', make: 'Tata', model: 'Starbus', year: 2022, createdAt: new Date(), updatedAt: new Date() },
    { busNumber: 'DL-1002', licensePlate: 'DL01AB1002', capacity: 45, status: 'inactive', fuelType: 'electric', make: 'Olectra', model: 'C9', year: 2023, createdAt: new Date(), updatedAt: new Date() },
    { busNumber: 'DL-1003', licensePlate: 'DL01AB1003', capacity: 40, status: 'inactive', fuelType: 'cng', make: 'Ashok Leyland', model: 'Viking', year: 2021, createdAt: new Date(), updatedAt: new Date() },
    { busNumber: 'DL-1004', licensePlate: 'DL01AB1004', capacity: 50, status: 'inactive', fuelType: 'hybrid', make: 'Volvo', model: 'B7R', year: 2023, createdAt: new Date(), updatedAt: new Date() },
    { busNumber: 'DL-1005', licensePlate: 'DL01AB1005', capacity: 45, status: 'maintenance', fuelType: 'diesel', make: 'Tata', model: 'Starbus', year: 2020, createdAt: new Date(), updatedAt: new Date() },
  ]);
  print('✅ Demo buses seeded');
}

print('🚌 Smart Transit database initialized successfully!');
