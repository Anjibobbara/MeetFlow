from flask import jsonify

def register_error_handlers(app):
    """Registers standard HTTP error handlers."""
    
    @app.errorhandler(404)
    def handle_404(error):
        return jsonify({
            'error': 'Not Found',
            'message': 'The requested resource or endpoint was not found on MeetFlow server.'
        }), 404

    @app.errorhandler(400)
    def handle_400(error):
        return jsonify({
            'error': 'Bad Request',
            'message': str(error.description) if hasattr(error, 'description') else 'Invalid request parameters.'
        }), 400

    @app.errorhandler(401)
    def handle_401(error):
        return jsonify({
            'error': 'Unauthorized',
            'message': 'Authentication required.'
        }), 401

    @app.errorhandler(403)
    def handle_403(error):
        return jsonify({
            'error': 'Forbidden',
            'message': 'You do not have permission to access this resource.'
        }), 403

    @app.errorhandler(500)
    def handle_500(error):
        return jsonify({
            'error': 'Internal Server Error',
            'message': 'An unexpected server error occurred. Please try again later.'
        }), 500
