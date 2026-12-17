import { NextResponse } from 'next/server';
import { createUser, findUserByEmail } from '../../../../lib/userService';
import { sendNewCustomerNotification } from '../../../../lib/email';
import { isUniqueViolation } from '../../../../lib/postgres';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, email, password, institution } = body || {};

    if (!name || !email || !password) {
      return NextResponse.json(
        { success: false, error: 'Name, email, and password are required.' },
        { status: 400 }
      );
    }

    if (typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const cleanName = String(name).trim();
    const cleanEmail = email.toLowerCase().trim();
    const cleanInstitution = typeof institution === 'string' ? institution.trim() : '';

    // Prevent account takeover: reject duplicate registrations instead of overwriting
    const existingUser = await findUserByEmail(cleanEmail);
    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          error: 'An account with this email already exists. Please sign in instead.',
        },
        { status: 409 }
      );
    }

    // Always force role to 'Customer' during public registration
    const savedUser = await createUser({
      name: cleanName,
      email: cleanEmail,
      password,
      institution: cleanInstitution,
    });

    // Await admin notification email so serverless/container hosts do not drop it
    try {
      await sendNewCustomerNotification({
        name: cleanName,
        email: cleanEmail,
        institution: cleanInstitution,
        role: savedUser.role || 'Customer',
        timestamp: new Date(),
      });
    } catch (emailErr) {
      console.error('[Register API] Failed to dispatch admin notification email:', emailErr);
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Account registered successfully! Welcome to Pharmavive.',
        user: {
          id: savedUser.id,
          name: savedUser.name,
          email: savedUser.email,
          institution: savedUser.institution,
          role: savedUser.role,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        {
          success: false,
          error: 'An account with this email already exists. Please sign in instead.',
        },
        { status: 409 }
      );
    }
    const errorMessage = error instanceof Error ? error.message : 'Internal server error.';
    console.error('Registration error:', errorMessage);
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
