import {z} from 'zod';
export const authSchema=z.object({email:z.string().email(),password:z.string().min(8)});
export const usernameSchema=z.string().regex(/^[a-z0-9][a-z0-9._]{2,23}$/);
export const letterSchema=z.object({recipientName:z.string().min(1).max(80),message:z.string().min(1).max(20000),openingStyle:z.enum(['wax','trifold','scroll','modern']).default('wax')});
