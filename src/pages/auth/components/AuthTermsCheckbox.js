import Checkbox from "../../../components/Atoms/Checkbox/Checkbox";

const AuthTermsCheckbox = ({ checked, onChange, className = "" }) => (
  <div className={`mb-[20px] flex items-start gap-[10px] ${className}`}>
    <span className="mt-[3px] flex shrink-0 items-center justify-center">
      <Checkbox
        id="remember_me"
        name="remember_me"
        checked={checked}
        onChange={onChange}
        ariaLabel="Agree to all Terms, Privacy Policy, and Return & Refund Policy"
        className="shrink-0"
      />
    </span>

    <span className="text-[13px] leading-5 font-inter text-[#667085]">
      I agree to all{" "}
      <span className="font-semibold text-[#031b52]">
        <a
          href="https://staging.samglobal1.com/terms-of-use"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          Terms
        </a>
        {", "}
        <a
          href="https://staging.samglobal1.com/privacy-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          Privacy Policy
        </a>
      </span>
      {" and "}
      <span className="font-semibold text-[#031b52]">
        <a
          href="https://staging.samglobal1.com/refund-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          Return & Refund Policy
        </a>
      </span>
      .
    </span>
  </div>
);

export default AuthTermsCheckbox;
