const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// ─── USER MODEL ──────────────────────────────────────────────────────────────

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, minlength: 6 },
  role: { type: String, enum: ['passenger', 'driver', 'admin'], default: 'passenger' },
  phone: { type: String },
  profilePicture: { type: String },
  pushSubscription: { type: mongoose.Schema.Types.Mixed },
  favoriteRoutes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Route' }],
  isActive: { type: Boolean, default: true },
  lastLogin: { type: Date },
}, { timestamps: true });

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

// ─── BUS MODEL ───────────────────────────────────────────────────────────────

const busSchema = new mongoose.Schema({
  busNumber: { type: String, required: true, unique: true },
  licensePlate: { type: String, required: true, unique: true },
  capacity: { type: Number, required: true, default: 40 },
  currentOccupancy: { type: Number, default: 0 },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedRoute: { type: mongoose.Schema.Types.ObjectId, ref: 'Route' },
  status: {
    type: String,
    enum: ['active', 'inactive', 'maintenance', 'out_of_service'],
    default: 'inactive',
  },
  make: { type: String },
  model: { type: String },
  year: { type: Number },
  fuelType: { type: String, enum: ['diesel', 'electric', 'hybrid', 'cng'], default: 'diesel' },
  lastServiceDate: { type: Date },
  lastKnownLocation: {
    latitude: Number,
    longitude: Number,
    timestamp: Date,
  },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

// ─── ROUTE MODEL ─────────────────────────────────────────────────────────────

const stopSchema = new mongoose.Schema({
  name: { type: String, required: true },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  sequenceNumber: { type: Number, required: true },
  scheduledArrival: { type: String }, // "HH:MM" format
  averageDwellTime: { type: Number, default: 60 }, // seconds
}, { _id: true });

const routeSchema = new mongoose.Schema({
  routeNumber: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String },
  stops: [stopSchema],
  color: { type: String, default: '#3B82F6' },
  polyline: { type: String }, // Encoded route polyline (GeoJSON)
  estimatedDuration: { type: Number }, // minutes
  distance: { type: Number }, // kilometers
  frequency: { type: Number }, // minutes between buses
  operatingHours: {
    start: { type: String, default: '05:30' },
    end: { type: String, default: '23:00' },
  },
  isActive: { type: Boolean, default: true },
  activeBuses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Bus' }],
  fareZone: { type: String },
  tags: [String],
}, { timestamps: true });

routeSchema.index({ 'stops.latitude': 1, 'stops.longitude': 1 });

// ─── LOCATION HISTORY MODEL ──────────────────────────────────────────────────

const locationHistorySchema = new mongoose.Schema({
  busId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true, index: true },
  routeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Route', index: true },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  speed: { type: Number, default: 0 },
  heading: { type: Number, default: 0 },
  accuracy: { type: Number },
  timestamp: { type: Date, default: Date.now, index: true },
  sessionId: { type: String }, // Groups locations per trip
}, {
  timeseries: {
    timeField: 'timestamp',
    metaField: 'busId',
    granularity: 'seconds',
  },
});

// ─── ETA LOG MODEL ───────────────────────────────────────────────────────────

const etaLogSchema = new mongoose.Schema({
  busId: { type: String, required: true },
  routeId: { type: String, required: true },
  stopId: { type: String, required: true },
  predictedETA: { type: Date },
  actualArrival: { type: Date },
  accuracy: { type: Number }, // difference in seconds
  model: { type: String }, // which ML model was used
  features: { type: mongoose.Schema.Types.Mixed }, // input features for audit
}, { timestamps: true });

const User = mongoose.model('User', userSchema);
const Bus = mongoose.model('Bus', busSchema);
const Route = mongoose.model('Route', routeSchema);
const LocationHistory = mongoose.model('LocationHistory', locationHistorySchema);
const ETALog = mongoose.model('ETALog', etaLogSchema);

module.exports = { User, Bus, Route, LocationHistory, ETALog };
