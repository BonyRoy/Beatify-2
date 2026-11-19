import React, { useState } from "react";
import { toast } from "react-toastify";
import { submitFeedback } from "../services/feedbackService";
import CreateAccountModal from "./CreateAccountModal";
import { useCreateAccount } from "../context/CreateAccountContext";
import "./FeedbackModal.css";

const CloseIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const validateEmail = (value) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!value.trim()) return "Please enter your email.";
  if (!emailRegex.test(value.trim()))
    return "Please enter a valid email address.";
  return null;
};

const FeedbackModal = ({ isOpen, onClose }) => {
  const {
    isLoggedIn,
    login,
    userName: authUserName,
    userEmail: authUserEmail,
  } = useCreateAccount();

  const [formData, setFormData] = useState({
    contactNumber: "",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!isLoggedIn) return;
    setError("");

    if (!authUserName.trim()) {
      setError("Please enter your name.");
      return;
    }
    const emailErr = validateEmail(authUserEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!formData.message.trim()) {
      setError("Please enter your feedback message.");
      return;
    }

    await doSubmit();
  };

  const doSubmit = async () => {
    setSubmitting(true);
    try {
      await submitFeedback({
        userName: authUserName.trim(),
        email: authUserEmail.trim(),
        contactNumber: (formData.contactNumber || "").trim() || null,
        message: formData.message.trim(),
      });
      toast.success("Feedback submitted successfully!");
      resetForm();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to submit feedback. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      contactNumber: "",
      message: "",
    });
    setError("");
  };

  const handleClose = () => {
    if (!submitting) {
      resetForm();
      onClose();
    }
  };

  if (!isOpen) return null;

  if (!isLoggedIn || !authUserEmail || !authUserName) {
    return (
      <CreateAccountModal
        isOpen
        title="Send Feedback"
        subtitle="Sign in with Google to send feedback."
        onClose={handleClose}
        onAccountCreated={login}
      />
    );
  }

  return (
    <>
      <div className="modal-overlay" onClick={handleClose} aria-hidden="true" />
      <div className="modal feedback-modal">
        <button
          type="button"
          className="modal__close-btn"
          onClick={handleClose}
          aria-label="Close"
          disabled={submitting}
        >
          <CloseIcon />
        </button>
        <div className="modal__content">
          <h3 className="modal__title">Send Feedback</h3>
          <p className="feedback-modal__subtitle">
            Share your thoughts, suggestions, or report issues.
          </p>
          <form onSubmit={handleSubmitForm} className="feedback-form">
            <div className="feedback-form-group">
              <label htmlFor="fb-userName">Name *</label>
              <input
                type="text"
                id="fb-userName"
                name="userName"
                value={authUserName}
                readOnly
              />
            </div>
            <div className="feedback-form-group">
              <label htmlFor="fb-email">Email *</label>
              <input
                type="email"
                id="fb-email"
                name="email"
                value={authUserEmail}
                readOnly
              />
            </div>
            <div className="feedback-form-group">
              <label htmlFor="fb-contactNumber">Mobile (optional)</label>
              <input
                type="tel"
                id="fb-contactNumber"
                name="contactNumber"
                value={formData.contactNumber}
                onChange={handleChange}
                placeholder="Your mobile number"
                disabled={submitting}
                inputMode="numeric"
              />
            </div>
            <div className="feedback-form-group">
              <label htmlFor="fb-message">Message *</label>
              <textarea
                id="fb-message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                placeholder="Your feedback..."
                disabled={submitting}
                rows={4}
              />
            </div>
            {error && <p className="feedback-form-error">{error}</p>}
            <div className="feedback-modal__actions">
              <button
                type="submit"
                className="modal__btn modal__btn--submit"
                disabled={submitting}
              >
                {submitting ? "Submitting..." : "Submit"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};

export default FeedbackModal;
