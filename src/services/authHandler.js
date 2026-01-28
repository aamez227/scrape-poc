import logger from '../utils/logger.js';
import { retrieveOTPviaIMAP, retrieveManualOTP, storeManualOTP } from './otpRetriever.js';
import config from '../config/loader.js';

/**
 * Handle username/password authentication
 */
export async function handleUsernamePasswordAuth(page, credentials) {
  const { username, password, usernameSelector, passwordSelector, submitSelector } = credentials;

  if (!username || !password) {
    throw new Error('Username and password are required');
  }

  logger.info('Attempting username/password authentication');

  try {
    // Wait for login form
    await page.waitForSelector(usernameSelector || 'input[type="email"], input[type="text"], input[name*="user"], input[name*="email"], input[id*="user"], input[id*="email"]', { timeout: 10000 });
    
    const usernameField = await page.$(usernameSelector || 'input[type="email"], input[type="text"], input[name*="user"], input[name*="email"], input[id*="user"], input[id*="email"]');
    const passwordField = await page.$(passwordSelector || 'input[type="password"]');
    
    if (!usernameField || !passwordField) {
      throw new Error('Could not find username or password fields');
    }

    // Fill in credentials
    await usernameField.fill(username);
    await passwordField.fill(password);

    // Submit form
    if (submitSelector) {
      await page.click(submitSelector);
    } else {
      // Try to find and click submit button
      const submitButton = await page.$('button[type="submit"], input[type="submit"], button:has-text("Sign in"), button:has-text("Login"), button:has-text("Log in")');
      if (submitButton) {
        await submitButton.click();
      } else {
        // Fallback: press Enter
        await passwordField.press('Enter');
      }
    }

    // Wait for navigation or success indicator
    await page.waitForTimeout(2000);
    
    // Check if we're still on login page (authentication failed)
    const currentUrl = page.url();
    const pageContent = await page.content();
    
    if (pageContent.toLowerCase().includes('invalid') || 
        pageContent.toLowerCase().includes('incorrect') ||
        pageContent.toLowerCase().includes('wrong password')) {
      throw new Error('Authentication failed: Invalid credentials');
    }

    logger.info('Username/password authentication successful');
    return true;
  } catch (error) {
    logger.error('Username/password authentication error:', error);
    throw error;
  }
}

/**
 * Handle email/OTP authentication
 */
export async function handleEmailOTPAuth(page, credentials, jobId) {
  const { 
    email, 
    emailSelector, 
    otpSelector, 
    submitSelector,
    otpMethod = 'manual',
    emailConfig,
    waitForOTPPage = false  // OTP appears on same page, no navigation 
  } = credentials;

  if (!email) {
    throw new Error('Email is required for OTP authentication');
  }

  logger.info(`Attempting email/OTP authentication (method: ${otpMethod})`);

  try {
    // Step 1: Check if already authenticated
    const currentUrl = page.url();
    if (!currentUrl.includes('/auth/sign-in') && !currentUrl.includes('/auth/sign-up')) {
      logger.info('Already authenticated - not on sign-in page');
      return true; // Already authenticated
    }
    
    // Step 1: Enter email
    // Always wait for email field (OTP appears on same page, so we're already on the right page)
    await page.waitForSelector(emailSelector || 'input[type="email"], input[name*="email"], input[id*="email"]', { timeout: 10000 });
    
    const emailField = await page.$(emailSelector || 'input[type="email"], input[name*="email"], input[id*="email"]');
    if (!emailField) {
      throw new Error('Could not find email input field');
    }

    // Wait for field to be interactable
    await emailField.waitForElementState('visible');
    await page.waitForTimeout(500);

    // Clear and fill email field - use multiple methods to ensure it works
    await emailField.click({ force: true });
    await page.waitForTimeout(200);
    
    // Select all and delete
    await emailField.press('Control+a');
    await page.waitForTimeout(100);
    await emailField.press('Delete');
    await page.waitForTimeout(100);
    
    // Fill email character by character to trigger any input events
    await emailField.fill(email, { force: true });
    await page.waitForTimeout(500);
    
    // Verify email was filled
    const emailValue = await emailField.inputValue();
    logger.info(`Email field value after fill: ${emailValue}`);
    
    if (emailValue !== email) {
      logger.warn(`Email field value mismatch. Expected: ${email}, Got: ${emailValue}. Retrying...`);
      // Try a different approach - focus and type
      await emailField.focus();
      await page.waitForTimeout(200);
      await emailField.fill('');
      await page.keyboard.type(email, { delay: 50 });
      await page.waitForTimeout(500);
      
      const retryValue = await emailField.inputValue();
      if (retryValue !== email) {
        throw new Error(`Failed to fill email field. Expected: ${email}, Got: ${retryValue}`);
      }
      logger.info(`Email filled successfully on retry: ${retryValue}`);
    }

    // Submit email (trigger OTP send)
    if (submitSelector) {
      await page.click(submitSelector);
    } else {
      // Look for "Sign In with Email" button - be more specific
      // Wait a bit for button to be ready
      await page.waitForTimeout(300);
      
      const submitButton = await page.$('button:has-text("Sign In with Email"), button:has-text("Sign in with Email")');
      if (submitButton) {
        // Check if button is enabled
        const isDisabled = await submitButton.isDisabled();
        if (isDisabled) {
          logger.warn('Submit button is disabled, waiting for it to enable...');
          await page.waitForFunction(
            (button) => !button.disabled,
            await submitButton.evaluateHandle(el => el),
            { timeout: 5000 }
          );
        }
        
        logger.info('Clicking "Sign In with Email" button...');
        await submitButton.click({ force: true });
      } else {
        // Try generic submit button
        const genericSubmit = await page.$('button[type="submit"]');
        if (genericSubmit) {
          logger.info('Clicking submit button...');
          await genericSubmit.click({ force: true });
        } else {
          logger.info('Pressing Enter on email field...');
          await emailField.press('Enter');
        }
      }
    }
    
    // Wait for network to be idle (form submission and page update)
    logger.info('Waiting for page to update after email submission...');
    
    // Wait for either success (OTP component) or error message
    try {
      await Promise.race([
        // Success: OTP component appears
        page.waitForFunction(
          () => {
            const bodyText = document.body.innerText || '';
            return bodyText.includes('Security code sent') || 
                   bodyText.includes('verification code') ||
                   !!document.querySelector('div[data-input-otp-container="true"]');
          },
          { timeout: 15000 }
        ),
        // Error: Account not found appears
        page.waitForFunction(
          () => {
            const bodyText = document.body.innerText || '';
            return bodyText.includes('Account not found') || 
                   bodyText.toLowerCase().includes('account not found');
          },
          { timeout: 15000 }
        ).then(() => {
          throw new Error('Account not found error detected');
        })
      ]);
      
      logger.info('Page updated after email submission');
    } catch (e) {
      if (e.message.includes('Account not found')) {
        throw new Error('Email submission failed: Account not found. The email address may not be registered in Unkey. Please use a registered email address or sign up first.');
      }
      logger.warn('Timeout waiting for page update, checking current state...');
    }
    
    // Check for error messages
    const pageContentAfterSubmit = await page.evaluate(() => document.body.innerText || '');
    logger.info(`Page content after submit: ${pageContentAfterSubmit.substring(0, 200)}`);
    
    if (pageContentAfterSubmit.includes('Account not found') || 
        pageContentAfterSubmit.toLowerCase().includes('account not found') ||
        pageContentAfterSubmit.includes('did you mean to sign up')) {
      throw new Error('Email submission failed: Account not found. The email address may not be registered in Unkey. Please use a registered email address or sign up first.');
    }
    
    if (pageContentAfterSubmit.includes('Invalid email') || 
        pageContentAfterSubmit.toLowerCase().includes('invalid email') ||
        pageContentAfterSubmit.includes('Please enter a valid email')) {
      throw new Error('Email submission failed: Invalid email format. Please check the email address.');
    }
    
    // Additional wait for dynamic content to render
    await page.waitForTimeout(1000);

    logger.info('Email submitted, waiting for OTP component to appear on same page...');
    
    // Step 2: Wait for OTP input field to appear on the same page
    // The OTP component appears on the same route (/sign-in), so we wait for it to become visible
    // Use multiple detection strategies since the component is dynamically rendered
    
    let otpDetected = false;
    
    try {
      // Strategy 1: Wait for "Security code sent!" text (most reliable indicator)
      logger.info('Waiting for "Security code sent!" text...');
      await page.waitForFunction(
        () => {
          const bodyText = document.body.innerText || document.body.textContent || '';
          const hasSecurityCode = bodyText.includes('Security code sent') || 
                                 bodyText.includes('security code sent') ||
                                 bodyText.includes('verification code') ||
                                 bodyText.includes('verification code sent');
          // Also check that we're not seeing error messages
          const hasError = bodyText.includes('Account not found') || 
                          bodyText.includes('account not found') ||
                          bodyText.includes('Invalid email');
          return hasSecurityCode && !hasError;
        },
        { timeout: 30000 }
      );
      logger.info('"Security code sent!" text detected');
      otpDetected = true;
      
      // Give it a moment for the component to fully render
      await page.waitForTimeout(1500);
      
    } catch (error) {
      // Check if there's an error message instead
      const currentText = await page.evaluate(() => document.body.innerText || '');
      if (currentText.includes('Account not found') || currentText.includes('account not found')) {
        throw new Error('Email submission failed: Account not found. The email address may not be registered.');
      }
      logger.warn('"Security code sent!" text not found, trying container selector...');
    }
    
    if (!otpDetected) {
      try {
        // Strategy 2: Wait for the OTP container
        logger.info('Waiting for OTP container...');
        await page.waitForSelector('div[data-input-otp-container="true"]', { timeout: 30000 });
        logger.info('OTP container detected');
        otpDetected = true;
        await page.waitForTimeout(1000);
      } catch (error) {
        logger.warn('OTP container not found, trying input selector...');
      }
    }
    
    // Now wait for the actual input field (it might be transparent but should be in DOM)
    try {
      logger.info('Waiting for OTP input field...');
      await page.waitForSelector(otpSelector || 'input[data-input-otp="true"], input[autocomplete="one-time-code"][data-input-otp="true"]', { 
        timeout: 15000,
        state: 'attached'  // Don't require visible since it's transparent
      });
      logger.info('OTP input field found in DOM');
      
      // Verify it exists and is interactable
      const inputExists = await page.evaluate(() => {
        const input = document.querySelector('input[data-input-otp="true"]');
        if (!input) return false;
        const style = window.getComputedStyle(input);
        // Check if it's interactable (pointer-events: all or auto)
        return style.pointerEvents === 'all' || style.pointerEvents === 'auto' || !style.pointerEvents.includes('none');
      });
      
      if (!inputExists) {
        throw new Error('OTP input found but not interactable');
      }
      
      logger.info('OTP input is interactable');
      
    } catch (error) {
      logger.error(`Failed to find OTP input: ${error.message}`);
      
      // Debug: Check what's actually on the page
      const pageInfo = await page.evaluate(() => {
        const bodyText = document.body.innerText || '';
        const hasSecurityCode = bodyText.includes('Security code sent') || bodyText.includes('verification code');
        const hasContainer = !!document.querySelector('div[data-input-otp-container="true"]');
        const hasInput = !!document.querySelector('input[data-input-otp="true"]');
        const url = window.location.href;
        return { hasSecurityCode, hasContainer, hasInput, url, bodyTextSnippet: bodyText.substring(0, 300) };
      });
      
      logger.error(`Page state: URL=${pageInfo.url}, hasSecurityCode=${pageInfo.hasSecurityCode}, hasContainer=${pageInfo.hasContainer}, hasInput=${pageInfo.hasInput}`);
      logger.error(`Page text snippet: ${pageInfo.bodyTextSnippet}`);
      
      // Last resort: try to find any input that might be the OTP
      const fallbackInput = await page.$('input[inputmode="numeric"], input[maxlength="6"], input[pattern*="d"]');
      if (!fallbackInput) {
        throw new Error(`Could not find OTP input field. Page state: URL=${pageInfo.url}, Security code text present: ${pageInfo.hasSecurityCode}`);
      }
      logger.warn('Using fallback OTP input selector');
    }
    
    logger.info('OTP component ready, retrieving OTP...');

    // Step 3: Retrieve OTP
    let otp;
    if (otpMethod === 'imap') {
      if (!emailConfig && (!process.env.IMAP_HOST || !process.env.IMAP_USER)) {
        throw new Error('IMAP configuration is required for IMAP OTP retrieval');
      }
      otp = await retrieveOTPviaIMAP(emailConfig || {}, {
        senderFilter: credentials.senderFilter,
        subjectFilter: credentials.subjectFilter,
      });
    } else {
      // Manual mode - wait for user to provide OTP via API
      logger.info(`Waiting for manual OTP submission for job ${jobId}...`);
      otp = await retrieveManualOTP(jobId);
    }

    if (!otp) {
      throw new Error('Failed to retrieve OTP');
    }

    logger.info(`OTP retrieved: ${otp.substring(0, 2)}****`);

    // Step 4: Enter OTP
    // The OTP input is a single transparent input field that accepts all 6 digits
    // It's positioned absolutely over the 6 visual boxes
    const otpField = await page.$(otpSelector || 'input[data-input-otp="true"], input[autocomplete="one-time-code"][data-input-otp="true"]');
    
    if (!otpField) {
      // Try fallback selectors
      const fallbackField = await page.$('input[inputmode="numeric"][maxlength="6"], input[pattern="^\\d+$"]');
      if (!fallbackField) {
        throw new Error('Could not find OTP input field');
      }
      logger.warn('Using fallback OTP input selector');
      await fallbackField.click({ force: true }); // Force click in case it's hidden
      await fallbackField.fill('');
      await fallbackField.fill(otp);
    } else {
      // Focus and fill the OTP input
      // The input is transparent but should be clickable (pointer-events: all)
      await otpField.click({ force: true });
      await page.waitForTimeout(200); // Small delay to ensure focus
      await otpField.fill(''); // Clear any existing value
      await otpField.fill(otp); // Fill the 6-digit OTP
      logger.info(`OTP entered: ${otp.substring(0, 2)}****`);
    }

    // Step 5: Submit OTP
    // Wait a moment for the OTP to be processed and form to validate
    await page.waitForTimeout(1000);
    
    // Look for the Continue button - it's a submit button in the form
    // Based on the HTML: <button type="submit" class="...">Continue</button>
    const otpSubmitButton = await page.$('form button[type="submit"], button:has-text("Continue")[type="submit"]');
    
    // Store current URL before submission
    const urlBeforeSubmit = page.url();
    
    if (otpSubmitButton) {
      // Check if button is enabled (form validation might disable it)
      const isDisabled = await otpSubmitButton.isDisabled();
      if (isDisabled) {
        logger.warn('Submit button is disabled, waiting for form validation...');
        await page.waitForFunction(
          (button) => !button.disabled,
          await otpSubmitButton.evaluateHandle(el => el),
          { timeout: 5000 }
        );
      }
      
      // Click and wait for navigation (authentication will cause page navigation)
      logger.info('Submitting OTP and waiting for navigation...');
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle', timeout: 15000 }).catch(() => {
          // Navigation might not happen if already on target page
          logger.debug('No navigation detected, continuing...');
        }),
        otpSubmitButton.click()
      ]);
      
      logger.info('OTP submitted via Continue button');
    } else {
      // Fallback: try pressing Enter on the OTP field
      logger.warn('Continue button not found, trying Enter key');
      const fieldToUse = otpField || await page.$('input[data-input-otp="true"]');
      if (fieldToUse) {
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'networkidle', timeout: 15000 }).catch(() => {
            logger.debug('No navigation detected, continuing...');
          }),
          fieldToUse.press('Enter')
        ]);
      } else {
        throw new Error('Could not find OTP submit button or input field');
      }
    }

    // Wait for page to settle after navigation
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {
      logger.debug('Network idle timeout, continuing...');
    });
    await page.waitForTimeout(2000);

    // Check if authentication was successful by checking URL change
    const urlAfterSubmit = page.url();
    logger.info(`URL before OTP submit: ${urlBeforeSubmit}, after: ${urlAfterSubmit}`);
    
    // If we navigated away from sign-in page, authentication likely succeeded
    if (urlAfterSubmit !== urlBeforeSubmit && !urlAfterSubmit.includes('/auth/sign-in')) {
      logger.info('Email/OTP authentication successful - navigated away from sign-in page');
      return true;
    }
    
    // If still on sign-in page, check for error messages
    const pageContent = await page.evaluate(() => document.body.innerText || '').catch(() => '');
    
    if (pageContent.toLowerCase().includes('invalid') || 
        pageContent.toLowerCase().includes('incorrect') ||
        pageContent.toLowerCase().includes('wrong') ||
        pageContent.toLowerCase().includes('expired')) {
      throw new Error('Authentication failed: Invalid or expired OTP');
    }
    
    // If we're still on sign-in but no error, might be waiting for something
    if (urlAfterSubmit.includes('/auth/sign-in')) {
      logger.warn('Still on sign-in page after OTP submission. Checking page state...');
      // Wait a bit more and check again
      await page.waitForTimeout(3000);
      const finalUrl = page.url();
      if (!finalUrl.includes('/auth/sign-in')) {
        logger.info('Email/OTP authentication successful - finally navigated away');
        return true;
      }
    }

    logger.info('Email/OTP authentication completed');
    return true;
  } catch (error) {
    logger.error('Email/OTP authentication error:', error);
    throw error;
  }
}

/**
 * Main authentication handler
 */
export async function handleAuthentication(page, authConfig, jobId) {
  if (!authConfig || !authConfig.type) {
    logger.info('No authentication required');
    return false;
  }

  const { type, credentials } = authConfig;

  switch (type) {
    case 'username_password':
      return await handleUsernamePasswordAuth(page, credentials);
    
    case 'email_otp':
      return await handleEmailOTPAuth(page, credentials, jobId);
    
    default:
      throw new Error(`Unsupported authentication type: ${type}`);
  }
}

/**
 * Export function for storing manual OTP
 */
export { storeManualOTP };
