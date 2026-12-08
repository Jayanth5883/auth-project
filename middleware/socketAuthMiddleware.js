import jwt from "jsonwebtoken";

const socketAuthMiddleware =(socket,next)=>{
    // Get access token from Socket.IO handshake
    const token=socket.handshake.auth?.token;

    // Check weather token exists
    if(!token){
        return next(new Error("Access token is required"));
    }
    try{
        // Verify token using the existing access-token secret
        const decoded=jwt.verify(
            token,
            process.env.ACCESS_TOKEN_SECRET
        );
        // Attach authenticated user information to socket
        socket.user=decoded;

        // Allow connection
        next();
    }catch(error){
        next(new Error("Invalid or expired acces token"));
    }
}
export default socketAuthMiddleware