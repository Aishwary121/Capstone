import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  IdCard,
  ImagePlus,
  LockKeyhole,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { usePortal } from "../context";
import {
  PageHeading,
  Panel,
  Field,
  Select,
  SubmitForm,
  Notice,
  Avatar,
} from "../components/ui";
import TravelArt from "../components/TravelArt";

const regions = ["Jaipur", "Delhi", "Agra", "Udaipur"];
const localDate = (offset = 0) => {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};
const previewDate = (value) =>
  value
    ? new Date(value + "T12:00:00").toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Choose a date";

function SectionTitle({ number, icon: Icon, title, description }) {
  return (
    <div className="registration-section-heading">
      <span className="registration-section-icon">
        <Icon size={21} />
      </span>
      <div>
        <h2>
          <span>{number}</span>
          {title}
        </h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function Registration() {
  const { user, mutate, data } = usePortal();
  const navigate = useNavigate();
  const self = user.role === "TOURIST";
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [name, setName] = useState(self ? user.name : "");
  const [nationality, setNationality] = useState("India");
  const [region, setRegion] = useState(
    regions.includes(user.region) ? user.region : "Jaipur",
  );
  const [tripStart, setTripStart] = useState(() => localDate());
  const [tripEnd, setTripEnd] = useState(() => localDate(7));
  const photoInput = useRef(null);
  const photoReader = useRef(null);
  const photoVersion = useRef(0);
  const passwordId = useId();
  useEffect(
    () => () => {
      photoVersion.current += 1;
      photoReader.current?.abort();
    },
    [],
  );
  const clearPhoto = () => {
    photoVersion.current += 1;
    photoReader.current?.abort();
    setPhoto(null);
    setPhotoError("");
    setPhotoBusy(false);
    if (photoInput.current) photoInput.current.value = "";
  };
  const choosePhoto = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const version = ++photoVersion.current;
    photoReader.current?.abort();
    setPhoto(null);
    setPhotoError("");
    setPhotoBusy(false);
    if (
      file.size > 500000 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setPhotoError("Choose a JPEG, PNG or WebP image no larger than 500 KB.");
      event.target.value = "";
      return;
    }
    setPhotoBusy(true);
    const fail = () => {
      if (version !== photoVersion.current) return;
      setPhotoBusy(false);
      setPhotoError("This image could not be read. Choose another photograph.");
      if (photoInput.current) photoInput.current.value = "";
    };
    const reader = new FileReader();
    photoReader.current = reader;
    reader.onerror = fail;
    reader.onload = () => {
      if (version !== photoVersion.current) return;
      const image = new Image();
      image.onerror = fail;
      image.onload = () => {
        if (version !== photoVersion.current) return;
        setPhoto(String(reader.result));
        setPhotoBusy(false);
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  if (self && data.my)
    return (
      <div className="registration-page registration-complete">
        <div className="registration-complete-icon">
          <CheckCircle2 size={35} />
        </div>
        <PageHeading
          eyebrow="VISIT REGISTERED"
          title="Your digital identity is ready to view"
          description="Your travel record is already registered. Open My Digital ID to check its current status and trip validity."
        />
        <Link className="btn btn-primary" to="/app/id">
          <IdCard size={17} />
          Open My Digital ID
          <ArrowRight size={16} />
        </Link>
      </div>
    );

  return (
    <div className="registration-page">
      <PageHeading
        eyebrow={self ? "YOUR TRAVEL IDENTITY" : "ENTRY POINT REGISTRATION"}
        title={self ? "Register your visit" : "Register a new tourist"}
        description="A smooth arrival starts with a complete travel record."
        actions={
          <Link
            className="registration-back"
            to={self ? "/app" : "/app/tourists"}
          >
            <ArrowLeft size={16} />
            {self ? "Back to overview" : "Back to tourist registry"}
          </Link>
        }
      />
      <div className="registration-overview" aria-label="Registration sections">
        <a href="#visitor-details">
          <span>01</span>
          <UserRound size={17} />
          <div>
            <strong>Visitor details</strong>
            <small>Identity and account</small>
          </div>
        </a>
        <a href="#visit-information">
          <span>02</span>
          <MapPin size={17} />
          <div>
            <strong>Visit information</strong>
            <small>Dates and destination</small>
          </div>
        </a>
        <a href="#emergency-contact">
          <span>03</span>
          <Phone size={17} />
          <div>
            <strong>Emergency contact</strong>
            <small>Someone to reach</small>
          </div>
        </a>
      </div>
      <div className="registration-layout">
        <Panel
          className="registration-form-panel"
          title={
            <>
              <FileCheck2 size={19} />
              Tourist registration
            </>
          }
          description="Complete all fields. The photograph is optional."
        >
          <SubmitForm
            submit="Register & issue digital ID"
            onCancel={() => navigate(self ? "/app" : "/app/tourists")}
            onSubmit={async (form) => {
              if (photoBusy)
                throw new Error(
                  "Please wait for the photograph to finish loading.",
                );
              if (photoError)
                throw new Error(
                  "Choose a valid photograph or remove it before registering.",
                );
              const details = Object.fromEntries(form);
              details.photo = photo;
              if (self) {
                delete details.email;
                delete details.password;
              }
              const result = await mutate("/tourists", details, "POST");
              navigate(self ? "/app/id" : "/app/tourists");
              if (result.issuance !== "CONFIRMED")
                alert(
                  self
                    ? "Registration saved. Open My Digital ID to retry blockchain issuance."
                    : "Registration saved. Open the tourist record in the registry to retry blockchain issuance.",
                );
            }}
          >
            <section
              id="visitor-details"
              className="registration-form-section"
              aria-label="Visitor details"
            >
              <SectionTitle
                number="01"
                icon={UserRound}
                title="Visitor details"
                description="Use the visitor's details for their digital travel record."
              />
              <div className="registration-photo">
                <div className="registration-photo-avatar">
                  <Avatar name={name || "Visitor"} photo={photo} size="large" />
                  <span>
                    <ImagePlus size={14} />
                  </span>
                </div>
                <div className="registration-photo-field">
                  <Field
                    label="Photograph (optional)"
                    hint="JPEG, PNG or WebP. Up to 500 KB."
                  >
                    <input
                      ref={photoInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={choosePhoto}
                    />
                  </Field>
                  {photoBusy && (
                    <small className="registration-photo-status" role="status">
                      Preparing photograph...
                    </small>
                  )}
                  {(photo || photoError || photoBusy) && (
                    <button
                      type="button"
                      className="registration-remove-photo"
                      onClick={clearPhoto}
                    >
                      <Trash2 size={13} />
                      {photo ? "Remove photograph" : "Clear selection"}
                    </button>
                  )}
                </div>
              </div>
              {photoError && (
                <div role="alert">
                  <Notice type="danger">{photoError}</Notice>
                </div>
              )}
              <div className="form-grid">
                <Field
                  label="Full name"
                  name="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="section-tourist name"
                  placeholder="Enter the visitor's full name"
                  required
                  minLength={2}
                  maxLength={100}
                />
                <Field
                  label="Phone number"
                  name="phone"
                  type="tel"
                  autoComplete="section-tourist tel"
                  placeholder="+91 90000 00000"
                  required
                  minLength={7}
                  maxLength={25}
                />
                <Field
                  label="Nationality"
                  name="nationality"
                  value={nationality}
                  onChange={(event) => setNationality(event.target.value)}
                  required
                  minLength={2}
                  maxLength={80}
                />
                <Field
                  label="Mock passport / identity number"
                  name="document"
                  placeholder="DEMO-PASSPORT-1234"
                  autoComplete="off"
                  required
                  minLength={5}
                  maxLength={80}
                  hint="Use a fictional number for the capstone demo."
                />
                {!self && (
                  <>
                    <Field
                      label="Tourist email address"
                      name="email"
                      type="email"
                      autoComplete="section-tourist email"
                      placeholder="visitor@example.com"
                      required
                    />
                    <div className="field registration-password-field">
                      <label htmlFor={passwordId}>Temporary password</label>
                      <div className="registration-password-input">
                        <input
                          id={passwordId}
                          name="password"
                          type={passwordVisible ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={8}
                          maxLength={128}
                          required
                          placeholder="At least 8 characters"
                        />
                        <button
                          type="button"
                          aria-label={
                            passwordVisible
                              ? "Hide temporary password"
                              : "Show temporary password"
                          }
                          aria-pressed={passwordVisible}
                          onClick={() => setPasswordVisible((value) => !value)}
                        >
                          {passwordVisible ? (
                            <EyeOff size={17} />
                          ) : (
                            <Eye size={17} />
                          )}
                        </button>
                      </div>
                      <small>
                        Share this password with the tourist securely.
                      </small>
                    </div>
                  </>
                )}
              </div>
            </section>
            <section
              id="visit-information"
              className="registration-form-section"
              aria-label="Visit information"
            >
              <SectionTitle
                number="02"
                icon={MapPin}
                title="Visit information"
                description="Set the trip validity and the main destination region."
              />
              <div className="form-grid">
                <Field
                  label="Trip start date"
                  name="trip_start"
                  type="date"
                  value={tripStart}
                  required
                  onChange={(event) => {
                    const value = event.target.value;
                    setTripStart(value);
                    if (value && tripEnd && tripEnd < value) setTripEnd(value);
                  }}
                />
                <Field
                  label="Trip end date"
                  name="trip_end"
                  type="date"
                  value={tripEnd}
                  min={tripStart || undefined}
                  required
                  onChange={(event) => setTripEnd(event.target.value)}
                />
                <Select
                  label="Primary destination region"
                  name="region"
                  options={regions}
                  value={region}
                  onChange={(event) => setRegion(event.target.value)}
                  required
                />
                <Field
                  label="Places to visit"
                  name="destinations"
                  placeholder="City centre, local landmarks..."
                  required
                  minLength={2}
                  maxLength={500}
                />
              </div>
            </section>
            <section
              id="emergency-contact"
              className="registration-form-section"
              aria-label="Emergency contact"
            >
              <SectionTitle
                number="03"
                icon={Phone}
                title="Emergency contact"
                description="Add a trusted person who can be contacted if help is needed."
              />
              <div className="form-grid">
                <Field
                  label="Contact name"
                  name="contact_name"
                  autoComplete="section-emergency name"
                  placeholder="Full name"
                  required
                  minLength={2}
                  maxLength={100}
                />
                <Field
                  label="Relationship"
                  name="contact_relation"
                  placeholder="Parent / Spouse / Friend"
                  required
                  minLength={2}
                  maxLength={50}
                />
                <Field
                  label="Contact phone"
                  name="contact_phone"
                  type="tel"
                  autoComplete="section-emergency tel"
                  placeholder="+91 90000 00000"
                  required
                  minLength={7}
                  maxLength={25}
                />
                <Field
                  label="Contact email"
                  name="contact_email"
                  type="email"
                  autoComplete="section-emergency email"
                  placeholder="contact@example.com"
                  required
                />
              </div>
            </section>
            <div className="registration-consent">
              <label className="checkbox-label">
                <input type="checkbox" required />
                <span>
                  {self
                    ? "I confirm these details are correct and consent to processing my travel record."
                    : "I have reviewed these details with the visitor and have their consent to create this travel record."}
                </span>
              </label>
              <p>
                <LockKeyhole size={13} />
                Location sharing stays off until the tourist chooses to enable
                it.
              </p>
            </div>
          </SubmitForm>
        </Panel>
        <aside
          className="registration-sidebar"
          aria-label="Registration preview and guidance"
        >
          <section className="registration-preview">
            <div className="registration-preview-heading">
              <span>
                <IdCard size={18} />
                Digital identity preview
              </span>
              <small>Draft - not issued</small>
            </div>
            <div className="registration-preview-person">
              <Avatar name={name || "Visitor"} photo={photo} size="large" />
              <span>
                <small>NAME OF VISITOR</small>
                <strong>{name.trim() || "Visitor's full name"}</strong>
                <p>
                  {nationality || "Nationality"} / {region}
                </p>
              </span>
            </div>
            <div className="registration-preview-dates">
              <span>
                <small>VALID FROM</small>
                <strong>{previewDate(tripStart)}</strong>
              </span>
              <span>
                <small>VALID UNTIL</small>
                <strong>{previewDate(tripEnd)}</strong>
              </span>
            </div>
            <div className="registration-preview-footer">
              <ShieldCheck size={19} />
              <p>
                A unique reference and verification QR will be created after
                registration.
              </p>
            </div>
          </section>
          <Panel
            className="registration-guide"
            title="From arrival to a safer journey"
          >
            <ol>
              <li>
                <span>1</span>
                <div>
                  <strong>Check the visitor's details</strong>
                  <p>
                    Confirm their contact information, travel dates and
                    destination.
                  </p>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>Register and issue the ID</strong>
                  <p>
                    Save the travel record and request its blockchain integrity
                    entry.
                  </p>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>Help them get started</strong>
                  <p>
                    {self
                      ? "Open My Digital ID, review emergency contacts and choose your location-sharing preference."
                      : "Share their login details securely and show them My Digital ID and emergency contacts."}
                  </p>
                </div>
              </li>
            </ol>
          </Panel>
          <section className="registration-trust">
            <span className="registration-trust-icon">
              <ShieldCheck size={21} />
            </span>
            <h3>Built for a verifiable visit</h3>
            <ul>
              <li>
                <CheckCircle2 size={15} />
                QR verification and trip validity
              </li>
              <li>
                <CheckCircle2 size={15} />
                Encrypted mock identity number
              </li>
              <li>
                <CheckCircle2 size={15} />
                Consent-based location sharing
              </li>
            </ul>
            <div className="registration-travel-art">
              <TravelArt kind="city" />
            </div>
            <p>Travel with confidence. Stay connected.</p>
          </section>
          {data.demo && (
            <div className="registration-demo-note">
              <FileCheck2 size={17} />
              <p>
                <strong>Academic demonstration</strong>Use fictional identity
                numbers and sample contact details.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
